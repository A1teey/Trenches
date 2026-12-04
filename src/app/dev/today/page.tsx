import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Activity } from "@/lib/activity";
import { formatLongDate, startOfDayUtc, todayIn } from "@/lib/dates";
import { TodayView } from "@/components/today/today-view";

/**
 * Development-only preview of the Today view with sample data, so the layout
 * can be checked without signing in. Returns 404 in production.
 * Add ?empty to see the empty state. With no session, anything logged here
 * stays in the offline outbox (shown faded, "Log in again to sync").
 */
export default function DevTodayPreview({ searchParams }: PageProps<"/dev/today">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: Pick<PageProps<"/dev/today">, "searchParams">) {
  await connection();
  const empty = "empty" in (await searchParams);
  const { tz, now, today, dayStart, sample } = sampleData();
  const activities = empty ? [] : sample.filter((a) => a.started_at >= dayStart);

  return (
    <TodayView
      userId="dev-preview"
      babyName="Sample Baby"
      age="3 weeks, 2 days"
      dateLabel={formatLongDate(today)}
      dayStartIso={dayStart}
      activities={activities}
      timeZone={tz}
      units="metric"
      nowMs={now}
      defaultFeedMethod={null}
    />
  );
}

/** Sample activities relative to the current time (read once per request). */
function sampleData() {
  const tz = "Europe/London";
  const now = Date.now();
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  const today = todayIn(tz, new Date(now));
  const dayStart = startOfDayUtc(today, tz).toISOString();

  const sample: Activity[] = [
    { id: "1", type: "sleep", started_at: ago(25), ended_at: null, note: null, details: { location: "crib" } },
    { id: "2", type: "nappy", started_at: ago(40), ended_at: null, note: null, details: { contents: "both" } },
    { id: "3", type: "feed", started_at: ago(70), ended_at: ago(52), note: "Fussy on the left", details: { method: "breast", side: "both", amount_ml: null } },
    { id: "4", type: "sleep", started_at: ago(210), ended_at: ago(125), note: null, details: { location: "arms" } },
    { id: "5", type: "feed", started_at: ago(230), ended_at: ago(215), note: null, details: { method: "bottle", side: null, amount_ml: 120 } },
    { id: "6", type: "nappy", started_at: ago(240), ended_at: null, note: null, details: { contents: "wet" } },
  ];
  return { tz, now, today, dayStart, sample };
}
