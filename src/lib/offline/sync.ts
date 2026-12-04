/**
 * Sends the outbox to the server, oldest first, one at a time (a stop must
 * reach the server after the entry it stops).
 *
 * - No connection (the request itself fails): stop and try again later.
 * - Signed out: keep everything until the parent signs back in.
 * - The server refuses an entry for good (bad data, waited over a week):
 *   drop it and tell the parent, rather than block everything behind it.
 * - A temporary server error: retry a few times, then give up on that entry.
 */
import { logActivity, stopActivity, type ActionResult } from "@/lib/actions/activities";
import { bumpAttempts, readOutbox, removeItem, type OutboxItem } from "./outbox";

const MAX_ATTEMPTS = 5;

export type SyncState = "idle" | "syncing" | "offline" | "signed-out";

type Hooks = {
  onState?: (state: SyncState) => void;
  onDropped?: (message: string) => void;
};

type Send = (item: OutboxItem) => Promise<ActionResult>;

const defaultSend: Send = (item) =>
  item.kind === "log"
    ? logActivity(item.input, { id: item.id, loggedAt: item.loggedAt })
    : stopActivity(item.id, item.endedAt);

const inFlight = new Map<string, Promise<SyncState>>();

/** Send what's queued. Calls while a send is running share it. */
export function flushOutbox(userId: string, hooks: Hooks = {}, send: Send = defaultSend) {
  let run = inFlight.get(userId);
  if (!run) {
    run = drain(userId, hooks, send).finally(() => inFlight.delete(userId));
    inFlight.set(userId, run);
  }
  return run;
}

async function drain(userId: string, hooks: Hooks, send: Send): Promise<SyncState> {
  const done = (state: SyncState) => {
    hooks.onState?.(state);
    return state;
  };
  for (;;) {
    const [item] = readOutbox(userId);
    if (!item) return done("idle");
    hooks.onState?.("syncing");

    let res: ActionResult;
    try {
      res = await send(item);
    } catch {
      return done("offline");
    }

    if (res.ok) {
      removeItem(userId, item.key);
      continue;
    }
    if (res.signedOut) return done("signed-out");
    if (res.retry && item.attempts + 1 < MAX_ATTEMPTS) {
      bumpAttempts(userId, item.key);
      return done("offline");
    }
    removeItem(userId, item.key);
    hooks.onDropped?.(res.error);
  }
}
