/**
 * Daily summary (SPEC.md 5.6): plain arithmetic over what was logged today.
 * No predictions and no "schedule" — just a recap of what happened.
 *
 * Only activities that *started* today count, matching the Today counts.
 * A sleep that's still going counts up to `nowMs`.
 */

import { formatAmount, type Activity, type NappyDetails, type Units } from "./activity";
import { formatDuration } from "./dates";

export type DaySummary = { feeds: string; sleep: string; nappies: string };

const startMs = (a: Activity) => Date.parse(a.started_at);

export function summarizeDay(
  activities: Activity[],
  dayStartIso: string,
  nowMs: number,
  units: Units,
): DaySummary {
  const dayStart = Date.parse(dayStartIso);
  const today = activities.filter((a) => startMs(a) >= dayStart);

  return {
    feeds: feedLine(today.filter((a) => a.type === "feed"), units),
    sleep: sleepLine(today.filter((a) => a.type === "sleep"), nowMs),
    nappies: nappyLine(today.filter((a) => a.type === "nappy")),
  };
}

function feedLine(feeds: Activity[], units: Units): string {
  const n = feeds.length;
  if (n === 0) return "No feeds logged yet.";

  // Average gap between consecutive feed start times = (last − first) / (n − 1).
  const starts = feeds.map(startMs).sort((a, b) => a - b);
  let line =
    n === 1
      ? "1 feed today."
      : `${n} feeds today, averaging every ${formatDuration((starts[n - 1] - starts[0]) / (n - 1))}.`;

  let ml = 0;
  for (const a of feeds) {
    if (a.type === "feed" && a.details.amount_ml != null) ml += a.details.amount_ml;
  }
  if (ml > 0) line += ` ${formatAmount(ml, units)} from bottles.`;
  return line;
}

function sleepLine(sleeps: Activity[], nowMs: number): string {
  const n = sleeps.length;
  if (n === 0) return "No sleep logged yet.";

  const durations = sleeps.map((a) =>
    Math.max(0, (a.ended_at ? Date.parse(a.ended_at) : nowMs) - startMs(a)),
  );
  const total = durations.reduce((sum, d) => sum + d, 0);
  const running = sleeps.filter((a) => a.ended_at === null).length;

  if (n === 1) {
    return running
      ? `1 nap, ${formatDuration(total)} so far and still going.`
      : `1 nap totalling ${formatDuration(total)}.`;
  }

  let line = `${n} naps totalling ${formatDuration(total)}, longest ${formatDuration(Math.max(...durations))}`;
  if (running) line += `, including ${running === 1 ? "one" : running} still going`;
  return `${line}.`;
}

function nappyLine(nappies: Activity[]): string {
  const n = nappies.length;
  if (n === 0) return "No nappies logged yet.";

  const count = (c: "wet" | "dirty" | "both") =>
    nappies.filter((a) => a.type === "nappy" && a.details.contents === c).length;
  if (n === 1) {
    const c = (nappies[0].details as NappyDetails).contents;
    return `1 nappy (${c === "both" ? "wet + dirty" : c}).`;
  }
  const parts = [
    count("wet") && `${count("wet")} wet`,
    count("dirty") && `${count("dirty")} dirty`,
    count("both") && `${count("both")} wet + dirty`,
  ].filter(Boolean);

  return `${n} nappies: ${parts.join(", ")}.`;
}
