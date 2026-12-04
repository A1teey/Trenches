"use client";

import { useState, type FormEvent } from "react";
import { ML_PER_FL_OZ, type Activity, type ActivityType, type FeedDetails } from "@/lib/activity";
import { formatClock, todayIn } from "@/lib/dates";
import type { LogInput } from "@/lib/actions/activities";
import { Choice, Sheet, inputClass } from "./sheet";
import type { Units } from "./describe";

type FeedMethod = FeedDetails["method"];

const TITLES = { feed: "Log a feed", sleep: "Log sleep", nappy: "Log a nappy" } as const;
const EDIT_TITLES = { feed: "Edit feed", sleep: "Edit sleep", nappy: "Edit nappy" } as const;

const METHODS = [
  { value: "breast", label: "Breast" },
  { value: "bottle", label: "Bottle" },
  { value: "formula", label: "Formula" },
] as const;
const SIDES = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "both", label: "Both" },
] as const;
const LOCATIONS = [
  { value: "crib", label: "Cot" },
  { value: "arms", label: "Arms" },
  { value: "stroller", label: "Pram" },
  { value: "other", label: "Other" },
] as const;
const CONTENTS = [
  { value: "wet", label: "Wet" },
  { value: "dirty", label: "Dirty" },
  { value: "both", label: "Both" },
] as const;

export function LogSheet({
  type,
  timeZone,
  units,
  defaultFeedMethod,
  initial,
  onSubmit,
  onDelete,
  onClose,
}: {
  type: ActivityType;
  timeZone: string;
  units: Units;
  defaultFeedMethod: FeedMethod | null;
  /** Set when editing an existing entry (History). */
  initial?: Activity;
  onSubmit: (input: LogInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const editing = initial !== undefined;
  const v = initial ? initialValues(initial, timeZone, units) : null;

  // New entries default to "now"; mounting the sheet fresh keeps it current.
  const [time, setTime] = useState(() => v?.time ?? formatClock(new Date().toISOString(), timeZone));
  const [date, setDate] = useState(v?.date ?? "");
  const [maxDate] = useState(() => todayIn(timeZone));
  const [hours, setHours] = useState(v?.hours ?? "");
  const [mins, setMins] = useState(v?.mins ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [showNote, setShowNote] = useState(Boolean(initial?.note));
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [method, setMethod] = useState<FeedMethod | null>(v?.method ?? defaultFeedMethod);
  const [side, setSide] = useState<FeedDetails["side"]>(v?.side ?? null);
  const [amount, setAmount] = useState(v?.amount ?? "");
  const [location, setLocation] = useState<(typeof LOCATIONS)[number]["value"] | null>(v?.location ?? null);
  const [contents, setContents] = useState<(typeof CONTENTS)[number]["value"] | null>(v?.contents ?? null);

  const timed = type === "sleep" || (type === "feed" && method === "breast");
  const durationMin = hours || mins ? Number(hours || 0) * 60 + Number(mins || 0) : null;
  const startsTimer = timed && !durationMin;
  // Editing a finished sleep/breastfeed: it can't be turned back into a timer.
  const durationRequired = editing && timed && initial.ended_at !== null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (durationRequired && !durationMin) return setError("Enter how long it lasted.");
    let details: Record<string, unknown>;
    if (type === "feed") {
      if (!method) return setError("Choose breast, bottle or formula.");
      const ml = amount ? Number(amount) * (units === "imperial" ? ML_PER_FL_OZ : 1) : null;
      details = method === "breast"
        ? { method, side, amount_ml: null }
        : { method, side: null, amount_ml: ml != null ? Math.round(ml) : null };
    } else if (type === "sleep") {
      details = { location };
    } else {
      if (!contents) return setError("Choose wet, dirty or both.");
      details = { contents };
    }
    onSubmit({
      type,
      time,
      date: editing ? date : undefined,
      durationMin: timed && durationMin ? durationMin : null,
      note,
      details,
    });
  }

  return (
    <Sheet title={editing ? EDIT_TITLES[type] : TITLES[type]} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        {type === "feed" && (
          <Choice label="Type" options={METHODS} value={method} onChange={(v) => { setMethod(v); setError(null); }} />
        )}
        {type === "feed" && method === "breast" && (
          <Choice label="Side" options={SIDES} value={side} onChange={setSide} optional />
        )}
        {type === "feed" && (method === "bottle" || method === "formula") && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              Amount ({units === "imperial" ? "fl oz" : "ml"})
              <span className="font-normal opacity-60"> (optional)</span>
            </span>
            <input
              className={inputClass}
              type="number"
              inputMode="decimal"
              min={units === "imperial" ? 0.1 : 1}
              max={units === "imperial" ? 16 : 500}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        )}
        {type === "nappy" && (
          <Choice label="What was in it?" options={CONTENTS} value={contents} onChange={(v) => { setContents(v); setError(null); }} />
        )}

        <div className="flex gap-2">
          {editing && (
            <label className="block flex-1">
              <span className="mb-1.5 block text-sm font-medium">Date</span>
              <input
                className={inputClass}
                type="date"
                required
                max={maxDate}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          )}
          <label className="block flex-1">
            <span className="mb-1.5 block text-sm font-medium">{timed ? "Started at" : "Time"}</span>
            <input
              className={inputClass}
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
        </div>

        {timed && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">
              How long?{" "}
              {!durationRequired && (
                <span className="font-normal opacity-60">
                  {editing ? "(leave blank if still going)" : "(leave blank to start a timer)"}
                </span>
              )}
            </legend>
            <div className="flex gap-2">
              <label className="flex flex-1 items-center gap-2">
                <input
                  className={inputClass}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={12}
                  aria-label="Hours"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                />
                <span className="text-sm opacity-70">h</span>
              </label>
              <label className="flex flex-1 items-center gap-2">
                <input
                  className={inputClass}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  aria-label="Minutes"
                  value={mins}
                  onChange={(e) => setMins(e.target.value)}
                />
                <span className="text-sm opacity-70">m</span>
              </label>
            </div>
          </fieldset>
        )}

        {type === "sleep" && (
          <Choice label="Where?" options={LOCATIONS} value={location} onChange={setLocation} optional />
        )}

        {showNote ? (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Note</span>
            <textarea
              className={`${inputClass} h-20 py-3`}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              autoFocus={!initial?.note}
            />
          </label>
        ) : (
          <button
            type="button"
            onClick={() => setShowNote(true)}
            className="text-sm font-medium text-indigo-600 dark:text-indigo-400"
          >
            + Add a note
          </button>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="h-14 w-full rounded-2xl bg-indigo-600 text-base font-semibold text-white transition active:scale-[0.98]"
        >
          {editing ? "Save changes" : startsTimer ? "Start timer" : "Save"}
        </button>

        {editing && onDelete && (
          <button
            type="button"
            onClick={() => (confirmDelete ? onDelete() : setConfirmDelete(true))}
            className={`h-12 w-full rounded-2xl text-base font-semibold transition active:scale-[0.98] ${
              confirmDelete
                ? "bg-red-600 text-white"
                : "text-red-600 dark:text-red-400"
            }`}
          >
            {confirmDelete ? "Tap again to delete" : "Delete entry"}
          </button>
        )}
      </form>
    </Sheet>
  );
}

/** Form values for an existing entry, in the parent's timezone and units. */
function initialValues(a: Activity, timeZone: string, units: Units) {
  const started = new Date(a.started_at);
  const totalMin = a.ended_at
    ? Math.max(1, Math.round((Date.parse(a.ended_at) - started.getTime()) / 60_000))
    : null;
  const feed = a.type === "feed" ? a.details : null;
  const ml = feed?.amount_ml ?? null;
  return {
    time: formatClock(a.started_at, timeZone),
    date: todayIn(timeZone, started),
    // e.g. 45 → "", "45" · 90 → "1", "30" · 120 → "2", ""
    hours: totalMin != null && totalMin >= 60 ? String(Math.floor(totalMin / 60)) : "",
    mins: totalMin != null && totalMin % 60 !== 0 ? String(totalMin % 60) : "",
    method: feed?.method ?? null,
    side: feed?.side ?? null,
    amount:
      ml == null ? "" : units === "imperial" ? (ml / ML_PER_FL_OZ).toFixed(1) : String(ml),
    location: a.type === "sleep" ? a.details.location : null,
    contents: a.type === "nappy" ? a.details.contents : null,
  };
}
