"use client";

import { useEffect, useState, type ReactNode } from "react";
import { countToday, isRunning, type Activity, type ActivityType, type FeedDetails } from "@/lib/activity";
import { summarizeDay } from "@/lib/summary";
import type { LogInput } from "@/lib/actions/activities";
import { applyOutbox, unsyncedIds } from "@/lib/offline/outbox";
import { useOnline, useOutbox } from "@/lib/offline/use-outbox";
import { ActivityRow, TINT } from "@/components/activity-row";
import { AppTabs } from "@/components/app-tabs";
import type { Units } from "./describe";
import { LogBar } from "./log-bar";
import { LogSheet } from "./log-sheet";
import { SyncStatus } from "./sync-status";

export type TodayViewProps = {
  userId: string; // whose offline outbox to use
  babyName: string;
  age: string;
  dateLabel: string;
  dayStartIso: string; // local midnight, for counting "today"
  activities: Activity[]; // newest first
  timeZone: string;
  units: Units;
  nowMs: number;
  defaultFeedMethod: FeedDetails["method"] | null;
  headerAction?: ReactNode;
};

export function TodayView(p: TodayViewProps) {
  const [open, setOpen] = useState<ActivityType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(p.nowMs);
  const online = useOnline();
  // Everything is saved on the phone first and sent from there, so logging
  // works the same with or without signal.
  const outbox = useOutbox(p.userId, setError);
  const activities = applyOutbox(p.activities, outbox.items, p.timeZone, p.dayStartIso);
  const unsynced = unsyncedIds(outbox.items);

  // Keep "asleep 25m so far" ticking.
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  function log(input: LogInput) {
    setOpen(null);
    setError(null);
    outbox.add({
      kind: "log",
      key: crypto.randomUUID(),
      id: crypto.randomUUID(),
      loggedAt: new Date().toISOString(),
      input,
      attempts: 0,
    });
  }

  function stop(id: string) {
    setError(null);
    outbox.add({
      kind: "stop",
      key: crypto.randomUUID(),
      id,
      endedAt: new Date().toISOString(),
      attempts: 0,
    });
  }

  const counts = countToday(activities, p.dayStartIso);
  const summary = summarizeDay(activities, p.dayStartIso, nowMs, p.units);

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <main className="flex-1 px-5 pt-6 pb-36">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{p.babyName}</h1>
            <p className="opacity-70">{p.age}</p>
          </div>
          {p.headerAction}
        </header>

        <AppTabs current="today" />

        <SyncStatus online={online} state={outbox.state} waiting={outbox.items.length} />

        <section aria-label="Today's counts" className="mt-6">
          <p className="mb-2 text-sm font-medium opacity-60">Today · {p.dateLabel}</p>
          <div className="grid grid-cols-3 gap-2">
            <Count label={counts.feeds === 1 ? "feed" : "feeds"} value={counts.feeds} tint={TINT.feed} />
            <Count label={counts.naps === 1 ? "nap" : "naps"} value={counts.naps} tint={TINT.sleep} />
            <Count label={counts.nappies === 1 ? "nappy" : "nappies"} value={counts.nappies} tint={TINT.nappy} />
          </div>
        </section>

        <section aria-label="Today's timeline" className="mt-8">
          <h2 className="mb-3 text-sm font-medium opacity-60">Timeline</h2>
          {activities.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-black/15 px-4 py-8 text-center opacity-70 dark:border-white/20">
              Nothing logged yet today.
              <br />
              Tap a button below to start.
            </p>
          ) : (
            <ol className="space-y-2">
              {activities.map((a) => (
                <ActivityRow
                  key={a.id}
                  activity={a}
                  units={p.units}
                  timeZone={p.timeZone}
                  nowMs={nowMs}
                  pending={unsynced.has(a.id)}
                  footer={
                    isRunning(a) && (
                      <button
                        type="button"
                        onClick={() => stop(a.id)}
                        className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition active:scale-95"
                      >
                        {a.type === "sleep" ? "Woke up — stop" : "Finished — stop"}
                      </button>
                    )
                  }
                />
              ))}
            </ol>
          )}
        </section>

        {activities.length > 0 && (
          <section aria-label="Today's summary" className="mt-8">
            <h2 className="mb-3 text-sm font-medium opacity-60">Summary so far</h2>
            <ul className="space-y-2 rounded-2xl bg-black/[0.03] p-4 dark:bg-white/5">
              {(["feeds", "sleep", "nappies"] as const).map((k, i) => (
                <li key={k} className="flex gap-3">
                  <span aria-hidden>{["🍼", "🌙", "🧷"][i]}</span>
                  <span>{summary[k]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs opacity-50">
              A recap of what you&apos;ve logged today — not a schedule.
            </p>
          </section>
        )}
      </main>

      {error && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-32 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-red-600 px-4 py-3 text-sm text-white shadow-lg"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-semibold">
            OK
          </button>
        </div>
      )}

      <LogBar onOpen={setOpen} />

      {open && (
        <LogSheet
          key={open}
          type={open}
          timeZone={p.timeZone}
          units={p.units}
          defaultFeedMethod={p.defaultFeedMethod}
          onSubmit={log}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function Count({ label, value, tint }: { label: string; value: number; tint: string }) {
  return (
    <div className={`rounded-2xl px-3 py-4 text-center ${tint}`}>
      <p className="text-3xl font-bold tabular-nums">{value}</p>
      <p className="text-sm opacity-70">{label}</p>
    </div>
  );
}
