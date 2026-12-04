"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { enqueue, readOutbox, serverOutbox, subscribeOutbox, type OutboxItem } from "./outbox";
import { flushOutbox, type SyncState } from "./sync";

const RETRY_MS = 20_000;
/** Requests failing while the phone says it's online, before reloading the page. */
const RELOAD_AFTER_FAILURES = 3;

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Whether the phone thinks it has a connection (it can be wrong; sends still fail safely). */
export function useOnline() {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

/**
 * The parent's outbox, kept in sync with the server: sent on load, when the
 * connection returns, when the app comes back to the foreground, and every
 * 20s while anything is waiting.
 */
export function useOutbox(userId: string, onDropped: (message: string) => void) {
  const items = useSyncExternalStore(
    subscribeOutbox,
    () => readOutbox(userId),
    serverOutbox,
  );
  const [state, setState] = useState<SyncState>("idle");
  const failures = useRef(0);
  const dropped = useRef(onDropped);
  useEffect(() => {
    dropped.current = onDropped;
  });

  const sync = useCallback(() => {
    void flushOutbox(userId, {
      onState: (s) => {
        setState(s);
        if (s !== "offline") failures.current = 0;
        else if (navigator.onLine && ++failures.current >= RELOAD_AFTER_FAILURES) {
          // Online but every send fails: most likely the app was updated
          // since this page loaded (it was opened offline from the saved
          // copy). Reload once to pick up the new version; the outbox is
          // kept on the phone, so nothing is lost.
          if (!sessionStorage.getItem("trenches.reloaded")) {
            sessionStorage.setItem("trenches.reloaded", "1");
            location.reload();
          }
        }
      },
      onDropped: (m) => dropped.current(m),
    });
  }, [userId]);

  useEffect(() => {
    sync();
    const onVisible = () => document.visibilityState === "visible" && sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => {
      if (readOutbox(userId).length) sync();
    }, RETRY_MS);
    return () => {
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [sync, userId]);

  const add = useCallback(
    (item: OutboxItem) => {
      enqueue(userId, item);
      sync();
    },
    [sync, userId],
  );

  return { items, state, add };
}
