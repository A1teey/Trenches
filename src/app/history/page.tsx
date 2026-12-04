import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getHousehold } from "@/lib/data/household";
import { getHistory } from "@/lib/data/activities";
import { todayIn } from "@/lib/dates";
import type { ActivityType } from "@/lib/activity";
import { HistoryView } from "@/components/history/history-view";

export const metadata: Metadata = { title: "History · Trenches" };

const DEFAULT_DAYS = 7;
const MAX_DAYS = 366;

export default function HistoryPage({ searchParams }: PageProps<"/history">) {
  return (
    <Suspense fallback={<p className="m-auto opacity-60">Loading history…</p>}>
      <History searchParams={searchParams} />
    </Suspense>
  );
}

async function History({ searchParams }: Pick<PageProps<"/history">, "searchParams">) {
  const household = await getHousehold();
  if (!household) redirect("/login");
  if (!household.baby) redirect("/onboarding");

  const params = await searchParams;
  const rawType = typeof params.type === "string" ? params.type : null;
  const type: ActivityType | null =
    rawType === "feed" || rawType === "sleep" || rawType === "nappy" ? rawType : null;
  const rawDays = Number(params.days);
  const days = Number.isInteger(rawDays)
    ? Math.min(Math.max(rawDays, DEFAULT_DAYS), MAX_DAYS)
    : DEFAULT_DAYS;

  const { baby, timezone } = household;
  const now = new Date();
  const today = todayIn(timezone, now);
  const { activities, hasEarlier } = await getHistory(baby.id, today, timezone, days, type);

  return (
    <HistoryView
      activities={activities}
      today={today}
      days={days}
      type={type}
      hasEarlier={hasEarlier && days < MAX_DAYS}
      timeZone={timezone}
      units={household.units}
      nowMs={now.getTime()}
      defaultFeedMethod={
        baby.feeding_method === "breast" || baby.feeding_method === "formula"
          ? baby.feeding_method
          : null
      }
    />
  );
}
