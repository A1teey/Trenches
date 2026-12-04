"use client";

import { useEffect, useOptimistic, useState, useTransition, type ReactNode } from "react";
import {
  countToday,
  isRunning,
  isTimed,
  type Activity,
  type ActivityType,
  type FeedDetails,
} from "@/lib/activity";
import { resolveLoggedTime } from "@/lib/dates";
import { summarizeDay } from "@/lib/summary";
import { logActivity, stopActivity, type LogInput } from "@/lib/actions/activities";
import { ActivityRow, TINT, isPending } from "@/components/activity-row";
import { AppTabs } from "@/components/app-tabs";
import type { Units } from "./describe";
import { LogBar } from "./log-bar";
import { LogSheet } from "./log-sheet";

export type TodayViewProps = {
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

type Change =
  | { kind: "add"; activity: Activity }
  | { kind: "stop"; id: string; endedAt: string };

const byNewest = (a: Activity, b: Activity) => Date.parse(b.started_at) - Date.parse(a.started_at);

/** Mirrors what the server does, so the screen updates before it replies. */
function applyChange(list: Activity[], change: Change): Activity[] {
  if (change.kind === "stop") {
    return list.map((a) => (a.id === change.id ? { ...a, ended_at: change.endedAt } : a));
  }
  const next = change.activity;
  // Starting a timer stops a running one of the same kind (as the server does).
  const stopped = isRunning(next)
    ? list.map((a) =>
        isRunning(a) && a.type === next.type && a.started_at < next.started_at
          ? { ...a, ended_at: next.started_at }
          : a,
      )
    : list;
  return [next, ...stopped].sort(byNewest);
}

function toOptimistic(input: LogInput, timeZone: string): Activity {
  const started = resolveLoggedTime(input.time, timeZone);
  const timed = isTimed(input.type, input.details as Activity["details"]);
  const ended =
    timed && input.durationMin
      ? new Date(started.getTime() + input.durationMin * 60_000).toISOString()
      : null;
  return {
    id: `pending-${started.getTime()}-${Math.random()}`,
    type: input.type,
    started_at: started.toISOString(),
    ended_at: ended,
    note: input.note.trim() || null,
    details: input.details,
  } as Activity;
}

export function TodayView(p: TodayViewProps) {
  const [activities, addChange] = useOptimistic(p.activities, applyChange);
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState<ActivityType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(p.nowMs);

  // Keep "asleep 25m so far" ticking.
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  function log(input: LogInput) {
    setOpen(null);
    setError(null);
    startTransition(async () => {
      addChange({ kind: "add", activity: toOptimistic(input, p.timeZone) });
      const res = await logActivity(input);
      if (!res.ok) setError(res.error);
    });
  }

  function stop(id: string) {
    setError(null);
    startTransition(async () => {
      addChange({ kind: "stop", id, endedAt: new Date().toISOString() });
      const res = await stopActivity(id);
      if (!res.ok) setError(res.error);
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
                  footer={
                    isRunning(a) && !isPending(a) && (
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
