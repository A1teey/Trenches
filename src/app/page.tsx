import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getHousehold } from "@/lib/data/household";
import { getTodayActivities } from "@/lib/data/activities";
import { formatAge, formatLongDate, startOfDayUtc, todayIn } from "@/lib/dates";
import { TodayView } from "@/components/today/today-view";

export default function TodayPage() {
  return (
    <Suspense fallback={<p className="m-auto opacity-60">Loading today…</p>}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const household = await getHousehold();
  if (!household) redirect("/login");
  if (!household.baby) redirect("/onboarding");

  const { baby, timezone } = household;
  const now = new Date();
  const today = todayIn(timezone, now);
  const activities = await getTodayActivities(baby.id, today, timezone);

  return (
    <TodayView
      userId={household.userId}
      babyName={baby.name}
      age={formatAge(baby.date_of_birth, today)}
      dateLabel={formatLongDate(today)}
      dayStartIso={startOfDayUtc(today, timezone).toISOString()}
      activities={activities}
      timeZone={timezone}
      units={household.units}
      nowMs={now.getTime()}
      // Pre-select the feed type from onboarding; "mixed" picks each time.
      defaultFeedMethod={
        baby.feeding_method === "breast" || baby.feeding_method === "formula"
          ? baby.feeding_method
          : null
      }
    />
  );
}
