/**
 * The offline outbox: new entries and timer stops are saved on the phone
 * first, shown straight away, and sent to the server in order (now if there's
 * signal, otherwise when it comes back). See sync.ts for the sending.
 *
 * Kept in localStorage, one list per signed-in user, so entries made while
 * signed out or offline are never sent to someone else's account.
 */
import { isRunning, isTimed, type Activity } from "@/lib/activity";
import { resolveLoggedTime } from "@/lib/dates";
import type { LogInput } from "@/lib/actions/activities";

export type OutboxItem =
  | {
      kind: "log";
      key: string; // this queue entry
      id: string; // the new activity's id, made on the phone
      loggedAt: string; // when Save was tapped (ISO)
      input: LogInput;
      attempts: number;
    }
  | {
      kind: "stop";
      key: string;
      id: string; // the activity being stopped
      endedAt: string; // when Stop was tapped (ISO)
      attempts: number;
    };

const PREFIX = "trenches.outbox.";
const storageKey = (userId: string) => PREFIX + userId;

// ---------------------------------------------------------------------------
// Showing queued changes on Today (pure, unit-tested)

const byNewest = (a: Activity, b: Activity) => Date.parse(b.started_at) - Date.parse(a.started_at);

/** The activity a queued log will become, using the same rules as the server. */
export function queuedActivity(
  item: Extract<OutboxItem, { kind: "log" }>,
  timeZone: string,
): Activity {
  const { input } = item;
  const started = resolveLoggedTime(input.time, timeZone, new Date(item.loggedAt));
  const timed = isTimed(input.type, input.details as Activity["details"]);
  const ended =
    timed && input.durationMin
      ? new Date(started.getTime() + input.durationMin * 60_000).toISOString()
      : null;
  return {
    id: item.id,
    type: input.type,
    started_at: started.toISOString(),
    ended_at: ended,
    note: input.note.trim() || null,
    details: input.details,
  } as Activity;
}

/**
 * Today's list with the outbox applied on top of what the server sent, in
 * queue order. Entries the server already has are left as the server says.
 * Like the server, only today's entries plus still-running timers are listed.
 */
export function applyOutbox(
  server: Activity[],
  items: OutboxItem[],
  timeZone: string,
  dayStartIso: string,
): Activity[] {
  const known = new Set(server.map((a) => a.id));
  let list = server;
  for (const item of items) {
    if (item.kind === "stop") {
      list = list.map((a) =>
        a.id === item.id && a.ended_at === null && a.started_at <= item.endedAt
          ? { ...a, ended_at: item.endedAt }
          : a,
      );
      continue;
    }
    if (known.has(item.id)) continue;
    const next = queuedActivity(item, timeZone);
    // Starting a timer stops a running one of the same kind (as the server does).
    if (isRunning(next)) {
      list = list.map((a) =>
        isRunning(a) && a.type === next.type && a.started_at < next.started_at
          ? { ...a, ended_at: next.started_at }
          : a,
      );
    }
    list = [...list, next];
  }
  const dayStart = Date.parse(dayStartIso);
  return list
    .filter((a) => known.has(a.id) || Date.parse(a.started_at) >= dayStart || isRunning(a))
    .sort(byNewest);
}

/** Ids of activities that exist only on this phone so far. */
export function unsyncedIds(items: OutboxItem[]): Set<string> {
  return new Set(items.filter((i) => i.kind === "log").map((i) => i.id));
}

// ---------------------------------------------------------------------------
// Storage

const EMPTY: OutboxItem[] = [];
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; items: OutboxItem[] }>();

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // e.g. storage blocked in private browsing
  }
}

/** The queue for this user, oldest first. Same array until it changes. */
export function readOutbox(userId: string): OutboxItem[] {
  const raw = storage()?.getItem(storageKey(userId)) ?? null;
  const hit = cache.get(userId);
  if (hit && hit.raw === raw) return hit.items;
  let items = EMPTY;
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      // Corrupt entry: start again rather than break the app.
    }
  }
  cache.set(userId, { raw, items });
  return items;
}

function writeOutbox(userId: string, items: OutboxItem[]) {
  const store = storage();
  if (!store) return;
  if (items.length) store.setItem(storageKey(userId), JSON.stringify(items));
  else store.removeItem(storageKey(userId));
  listeners.forEach((l) => l());
}

export function enqueue(userId: string, item: OutboxItem) {
  writeOutbox(userId, [...readOutbox(userId), item]);
}

export function removeItem(userId: string, key: string) {
  writeOutbox(
    userId,
    readOutbox(userId).filter((i) => i.key !== key),
  );
}

export function bumpAttempts(userId: string, key: string) {
  writeOutbox(
    userId,
    readOutbox(userId).map((i) => (i.key === key ? { ...i, attempts: i.attempts + 1 } : i)),
  );
}

/** Forget every account's queue on this phone (after deleting the account). */
export function clearAllOutboxes() {
  const store = storage();
  if (!store) return;
  for (let i = store.length - 1; i >= 0; i--) {
    const k = store.key(i);
    if (k?.startsWith(PREFIX)) store.removeItem(k);
  }
  listeners.forEach((l) => l());
}

/** For useSyncExternalStore: changes here and in other tabs. */
export function subscribeOutbox(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(PREFIX)) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const serverOutbox = () => EMPTY;
