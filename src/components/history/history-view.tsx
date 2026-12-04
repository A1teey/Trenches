"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { isTimed, type Activity, type ActivityType, type FeedDetails } from "@/lib/activity";
import { addDays, formatLongDate, todayIn, zonedTimeToUtc } from "@/lib/dates";
import { deleteActivity, updateActivity, type LogInput } from "@/lib/actions/activities";
import { ActivityRow } from "@/components/activity-row";
import { AppTabs } from "@/components/app-tabs";
import { LogSheet } from "@/components/today/log-sheet";
import type { Units } from "@/components/today/describe";

export type HistoryViewProps = {
  activities: Activity[]; // newest first
  today: string;
  days: number;
  type: ActivityType | null;
  hasEarlier: boolean;
  timeZone: string;
  units: Units;
  nowMs: number;
  defaultFeedMethod: FeedDetails["method"] | null;
};

type Change = { kind: "update"; activity: Activity } | { kind: "delete"; id: string };

const FILTERS = [
  { value: null, label: "All" },
  { value: "feed", label: "Feeds" },
  { value: "sleep", label: "Sleep" },
  { value: "nappy", label: "Nappies" },
] as const;

const byNewest = (a: Activity, b: Activity) => Date.parse(b.started_at) - Date.parse(a.started_at);

function applyChange(list: Activity[], change: Change): Activity[] {
  if (change.kind === "delete") return list.filter((a) => a.id !== change.id);
  return list.map((a) => (a.id === change.activity.id ? change.activity : a)).sort(byNewest);
}

/** What an edited entry will look like once saved (mirrors the server). */
function edited(a: Activity, input: LogInput, timeZone: string): Activity {
  const started = zonedTimeToUtc(input.date!, input.time, timeZone);
  const timed = isTimed(a.type, input.details as Activity["details"]);
  return {
    ...a,
    started_at: started.toISOString(),
    ended_at:
      timed && input.durationMin
        ? new Date(started.getTime() + input.durationMin * 60_000).toISOString()
        : null,
    details: input.details,
    note: input.note.trim() || null,
  } as Activity;
}

function historyHref(type: ActivityType | null, days: number) {
  const q = new URLSearchParams();
  if (type) q.set("type", type);
  if (days !== 7) q.set("days", String(days));
  const s = q.toString();
  return s ? `/history?${s}` : "/history";
}

function dayLabel(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return formatLongDate(date);
}

function daySummary(items: Activity[]) {
  const n = (t: ActivityType) => items.filter((a) => a.type === t).length;
  const part = (count: number, one: string, many: string) =>
    count ? `${count} ${count === 1 ? one : many}` : null;
  return [part(n("feed"), "feed", "feeds"), part(n("sleep"), "nap", "naps"), part(n("nappy"), "nappy", "nappies")]
    .filter(Boolean)
    .join(" · ");
}

export function HistoryView(p: HistoryViewProps) {
  const [activities, addChange] = useOptimistic(p.activities, applyChange);
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Group by the parent's local date, keeping newest-first order.
  const groups = new Map<string, Activity[]>();
  for (const a of activities) {
    const key = todayIn(p.timeZone, new Date(a.started_at));
    groups.set(key, [...(groups.get(key) ?? []), a]);
  }

  function save(a: Activity, input: LogInput) {
    setEditing(null);
    setError(null);
    startTransition(async () => {
      addChange({ kind: "update", activity: edited(a, input, p.timeZone) });
      const res = await updateActivity(a.id, input);
      if (!res.ok) setError(res.error);
    });
  }

  function remove(a: Activity) {
    setEditing(null);
    setError(null);
    startTransition(async () => {
      addChange({ kind: "delete", id: a.id });
      const res = await deleteActivity(a.id);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <main className="flex-1 px-5 pt-6 pb-10">
        <h1 className="text-2xl font-bold tracking-tight">History</h1>
        <AppTabs current="history" />

        <nav aria-label="Filter by type" className="mt-5 flex gap-1.5 sm:gap-2">
          {FILTERS.map((f) => {
            const active = f.value === p.type;
            return (
              <Link
                key={f.label}
                href={historyHref(f.value, p.days)}
                replace
                scroll={false}
                aria-current={active ? "true" : undefined}
                className={`flex h-10 min-w-0 flex-1 items-center justify-center rounded-full border px-2 text-sm sm:flex-none sm:px-4 font-medium transition ${
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-black/15 dark:border-white/20"
                }`}
              >
                {f.label}
              </Link>
            );
          })}
        </nav>

        {groups.size === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-black/15 px-4 py-8 text-center opacity-70 dark:border-white/20">
            Nothing logged in the last {p.days} days
            {p.type ? ` for this type` : ""}.
          </p>
        ) : (
          [...groups].map(([date, items]) => (
            <section key={date} aria-label={dayLabel(date, p.today)} className="mt-6">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{dayLabel(date, p.today)}</h2>
                <p className="text-sm opacity-60">{daySummary(items)}</p>
              </div>
              <ol className="space-y-2">
                {items.map((a) => (
                  <ActivityRow
                    key={a.id}
                    activity={a}
                    units={p.units}
                    timeZone={p.timeZone}
                    nowMs={p.nowMs}
                    onSelect={() => setEditing(a)}
                  />
                ))}
              </ol>
            </section>
          ))
        )}

        {p.hasEarlier && (
          <Link
            href={historyHref(p.type, p.days + 7)}
            replace
            scroll={false}
            className="mt-6 flex h-12 items-center justify-center rounded-2xl border border-black/15 font-semibold dark:border-white/20"
          >
            Show earlier days
          </Link>
        )}
      </main>

      {error && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-6 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-red-600 px-4 py-3 text-sm text-white shadow-lg"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-semibold">
            OK
          </button>
        </div>
      )}

      {editing && (
        <LogSheet
          key={editing.id}
          type={editing.type}
          initial={editing}
          timeZone={p.timeZone}
          units={p.units}
          defaultFeedMethod={p.defaultFeedMethod}
          onSubmit={(input) => save(editing, input)}
          onDelete={() => remove(editing)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
