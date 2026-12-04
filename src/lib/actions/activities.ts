"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getHousehold } from "@/lib/data/household";
import { isValidClock, isValidDate, resolveLoggedTime, zonedTimeToUtc } from "@/lib/dates";
import {
  FEED_METHODS,
  FEED_SIDES,
  NAPPY_CONTENTS,
  SLEEP_LOCATIONS,
  isTimed,
  type Activity,
  type ActivityType,
} from "@/lib/activity";

export type LogInput = {
  type: ActivityType;
  time: string; // "HH:mm" in the parent's timezone
  date?: string; // "YYYY-MM-DD"; edits only — new entries resolve to today/yesterday
  durationMin: number | null; // timed activities only; null = still running
  note: string;
  details: Record<string, unknown>;
};

/**
 * `retry: true` means the failure may be temporary (signed out, database
 * hiccup), so a queued offline entry should be kept and sent again later.
 */
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string; retry?: boolean; signedOut?: boolean };

/** Extra details sent with entries from the phone's offline outbox. */
export type LogMeta = {
  id?: string; // made on the phone, so a resend can't create a duplicate
  loggedAt?: string; // ISO time the parent tapped Save, which may be well before it arrives
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** How long an entry can sit in the outbox (e.g. a phone left offline) and still be accepted. */
const MAX_QUEUE_AGE_MS = 7 * 86_400_000;
const SIGNED_OUT: ActionResult = {
  ok: false,
  error: "Please sign in again.",
  retry: true,
  signedOut: true,
};

/**
 * When the phone says something happened. Phone clocks drift, so a time
 * slightly in the future becomes "now"; too old, or not a time, is refused.
 */
function clientTime(iso: unknown, now: Date): Date | "invalid" | null {
  if (iso == null) return null;
  if (typeof iso !== "string") return "invalid";
  const t = Date.parse(iso);
  if (!Number.isFinite(t) || t < now.getTime() - MAX_QUEUE_AGE_MS) return "invalid";
  return t > now.getTime() ? now : new Date(t);
}

/** Unique violation: the outbox resent an entry that was already saved. */
const DUPLICATE = "23505";
/** Check-constraint violation: the data itself is wrong, so retrying won't help. */
const CHECK_FAILED = "23514";

const MAX_DURATION_MIN = 12 * 60;
const MAX_AMOUNT_ML = 500;
const MAX_NOTE = 500;

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
  typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null;

/** Build a clean `details` object from untrusted input, or return an error. */
function cleanDetails(
  type: ActivityType,
  raw: Record<string, unknown>,
): Activity["details"] | string {
  switch (type) {
    case "feed": {
      const method = oneOf(FEED_METHODS, raw.method);
      if (!method) return "Choose breast, bottle or formula.";
      if (method === "breast") {
        return { method, side: oneOf(FEED_SIDES, raw.side), amount_ml: null };
      }
      let amount: number | null = null;
      if (raw.amount_ml != null && raw.amount_ml !== "") {
        amount = Number(raw.amount_ml);
        if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT_ML) {
          return `Enter an amount between 1 and ${MAX_AMOUNT_ML} ml.`;
        }
        amount = Math.round(amount);
      }
      return { method, side: null, amount_ml: amount };
    }
    case "sleep":
      return { location: oneOf(SLEEP_LOCATIONS, raw.location) };
    case "nappy": {
      const contents = oneOf(NAPPY_CONTENTS, raw.contents);
      if (!contents) return "Choose wet, dirty or both.";
      return { contents };
    }
  }
}

type Row = {
  type: ActivityType;
  started: Date;
  ended: Date | null; // null = running (timed) or a one-off event
  timed: boolean;
  details: Activity["details"];
  note: string | null;
};

/** Validate untrusted input into a row to save, or return an error message. */
function buildRow(input: LogInput, timeZone: string, now: Date): Row | string {
  const type = oneOf(["feed", "sleep", "nappy"] as const, input?.type);
  if (!type) return "Unknown activity.";
  if (!isValidClock(input.time)) return "Enter a valid time.";

  const details = cleanDetails(type, input.details ?? {});
  if (typeof details === "string") return details;

  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > MAX_NOTE) return "Keep the note under 500 characters.";

  // New entries give only a clock time (today, or yesterday if that's in the
  // future). Edits from History also give the date.
  let started: Date;
  if (input.date != null) {
    if (!isValidDate(input.date)) return "Enter a valid date.";
    started = zonedTimeToUtc(input.date, input.time, timeZone);
    if (started.getTime() > now.getTime() + 60_000) return "That time is in the future.";
  } else {
    started = resolveLoggedTime(input.time, timeZone, now);
  }

  // Timed activities: a duration means it's finished; none means it's running.
  let ended: Date | null = null;
  const timed = isTimed(type, details);
  if (timed && input.durationMin != null) {
    const mins = Number(input.durationMin);
    if (!Number.isInteger(mins) || mins < 1 || mins > MAX_DURATION_MIN) {
      return "Enter a duration between 1 minute and 12 hours.";
    }
    ended = new Date(started.getTime() + mins * 60_000);
    if (ended.getTime() > now.getTime() + 60_000) {
      return "That would end in the future. Shorten it, or leave it blank to start a timer.";
    }
  }

  return { type, started, ended, timed, details, note: note || null };
}

export async function logActivity(input: LogInput, meta: LogMeta = {}): Promise<ActionResult> {
  const household = await getHousehold();
  if (!household?.baby) return SIGNED_OUT;

  if (meta.id != null && (typeof meta.id !== "string" || !UUID.test(meta.id))) {
    return { ok: false, error: "Unknown activity." };
  }
  const now = new Date();
  const loggedAt = clientTime(meta.loggedAt, now);
  if (loggedAt === "invalid") {
    return { ok: false, error: "That entry waited too long to sync, so it wasn't saved." };
  }

  // "Today or yesterday" is worked out from when the parent tapped Save, not
  // when it arrived: a feed logged offline at 23:50 stays on that day.
  const row = buildRow(input, household.timezone, loggedAt ?? now);
  if (typeof row === "string") return { ok: false, error: row };
  const { type, started, ended, timed, details, note } = row;

  const supabase = await createClient();
  const failed = (code?: string): ActionResult => ({
    ok: false,
    error: "Couldn't save that. Please try again.",
    retry: code !== CHECK_FAILED,
  });

  // Starting a new timer stops any timer of the same kind that's still running
  // (e.g. a sleep someone forgot to stop), ending it when the new one starts.
  if (timed && ended === null) {
    let running = supabase
      .from("activities")
      .update({ ended_at: started.toISOString() })
      .eq("baby_id", household.baby.id)
      .eq("type", type)
      .is("ended_at", null)
      .lt("started_at", started.toISOString());
    if (type === "feed") running = running.eq("details->>method", "breast");
    if (meta.id) running = running.neq("id", meta.id);
    const { error } = await running;
    if (error) return failed(error.code);
  }

  const { error } = await supabase.from("activities").insert({
    ...(meta.id ? { id: meta.id } : {}),
    baby_id: household.baby.id,
    type,
    started_at: started.toISOString(),
    ended_at: ended?.toISOString() ?? null,
    details,
    note,
  });
  if (error && error.code !== DUPLICATE) return failed(error.code);

  refresh();
  return { ok: true };
}

/**
 * Edit an existing activity. Its type can't change. A finished sleep or
 * breastfeed needs a duration; only one that's still running may stay open.
 */
export async function updateActivity(id: string, input: LogInput): Promise<ActionResult> {
  const household = await getHousehold();
  if (!household?.baby) return SIGNED_OUT;
  if (typeof id !== "string") return { ok: false, error: "Unknown activity." };

  const supabase = await createClient();
  const { data: existing, error: findError } = await supabase
    .from("activities")
    .select("type, ended_at")
    .eq("id", id)
    .eq("baby_id", household.baby.id)
    .maybeSingle();
  if (findError) return { ok: false, error: "Couldn't save that. Please try again." };
  if (!existing) return { ok: false, error: "That entry no longer exists." };

  const row = buildRow(
    { ...input, type: existing.type as ActivityType },
    household.timezone,
    new Date(),
  );
  if (typeof row === "string") return { ok: false, error: row };
  if (row.timed && row.ended === null && existing.ended_at !== null) {
    return { ok: false, error: "Enter how long it lasted." };
  }

  const { error } = await supabase
    .from("activities")
    .update({
      started_at: row.started.toISOString(),
      ended_at: row.ended?.toISOString() ?? null,
      details: row.details,
      note: row.note,
    })
    .eq("id", id)
    .eq("baby_id", household.baby.id);
  if (error) return { ok: false, error: "Couldn't save that. Please try again." };

  refresh();
  return { ok: true };
}

export async function deleteActivity(id: string): Promise<ActionResult> {
  const household = await getHousehold();
  if (!household?.baby) return { ok: false, error: "Please sign in again." };
  if (typeof id !== "string") return { ok: false, error: "Unknown activity." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("activities")
    .delete()
    .eq("id", id)
    .eq("baby_id", household.baby.id);
  if (error) return { ok: false, error: "Couldn't delete that. Please try again." };

  refresh();
  return { ok: true };
}

/**
 * Stop a running sleep or breastfeed, now or at `endedAt` (when the parent
 * tapped Stop, if it was queued offline). Stopping one that's already
 * stopped counts as done, so a resent stop is harmless.
 */
export async function stopActivity(id: string, endedAt?: string): Promise<ActionResult> {
  const household = await getHousehold();
  if (!household?.baby) return SIGNED_OUT;
  if (typeof id !== "string") return { ok: false, error: "Unknown activity." };

  const now = new Date();
  const at = clientTime(endedAt, now);
  if (at === "invalid") return { ok: false, error: "That stop waited too long to sync." };
  const end = (at ?? now).toISOString();

  const supabase = await createClient();
  const { error } = await supabase
    .from("activities")
    .update({ ended_at: end })
    .eq("id", id)
    .eq("baby_id", household.baby.id)
    .is("ended_at", null)
    .lte("started_at", end);
  if (error) {
    return { ok: false, error: "Couldn't stop that. Please try again.", retry: error.code !== CHECK_FAILED };
  }

  refresh();
  return { ok: true };
}
