import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { Activity, ActivityType, FeedDetails } from "@/lib/activity";
import { todayIn } from "@/lib/dates";
import { HistoryView } from "@/components/history/history-view";

/**
 * Development-only preview of History with three days of sample data.
 * Returns 404 in production. Filters work via ?type=feed|sleep|nappy.
 * Saving or deleting shows the optimistic change, then "Please sign in again".
 */
export default function DevHistoryPreview({ searchParams }: PageProps<"/dev/history">) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: Pick<PageProps<"/dev/history">, "searchParams">) {
  await connection();
  const params = await searchParams;
  const type = (["feed", "sleep", "nappy"] as const).find((t) => t === params.type) ?? null;
  const { tz, now, today, sample } = sampleData();
  const activities = type ? sample.filter((a) => a.type === type) : sample;

  return (
    <HistoryView
      activities={activities}
      today={today}
      days={7}
      type={type as ActivityType | null}
      hasEarlier
      timeZone={tz}
      units="metric"
      nowMs={now}
      defaultFeedMethod={null}
    />
  );
}

function sampleData() {
  const tz = "Europe/London";
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();
  const today = todayIn(tz, new Date(now));
  let id = 0;
  const feed = (h: number, d: Partial<FeedDetails>, mins?: number): Activity => ({
    id: `s${++id}`, type: "feed", started_at: ago(h), ended_at: mins ? ago(h - mins / 60) : null, note: null,
    details: { method: "breast", side: null, amount_ml: null, ...d },
  });
  const sleep = (h: number, mins: number): Activity => ({
    id: `s${++id}`, type: "sleep", started_at: ago(h), ended_at: ago(h - mins / 60), note: null, details: { location: "crib" },
  });
  const nappy = (h: number, contents: "wet" | "dirty" | "both"): Activity => ({
    id: `s${++id}`, type: "nappy", started_at: ago(h), ended_at: null, note: null, details: { contents },
  });

  const sample: Activity[] = [
    nappy(0.5, "wet"),
    feed(1, { side: "left" }, 20),
    sleep(3, 75),
    feed(5, { method: "bottle", amount_ml: 120 }),
    nappy(26, "both"),
    { ...feed(28, { side: "both" }, 25), note: "Very sleepy feed" },
    sleep(30, 120),
    nappy(50, "dirty"),
    feed(52, { method: "formula", amount_ml: 90 }),
  ];
  return { tz, now, today, sample };
}
