import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getHousehold } from "@/lib/data/household";
import { addYears, todayIn } from "@/lib/dates";
import { MAX_AGE_YEARS } from "@/lib/profile-rules";
import { SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Settings · Trenches" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="m-auto opacity-60">Loading settings…</p>}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const household = await getHousehold();
  if (!household) redirect("/login");
  if (!household.baby) redirect("/onboarding");

  const today = todayIn(household.timezone);
  // Every IANA timezone the runtime knows, plus the saved one if it's an alias.
  const timezones = Intl.supportedValuesOf("timeZone");
  if (!timezones.includes(household.timezone)) timezones.unshift(household.timezone);

  return (
    <SettingsView
      baby={household.baby}
      email={household.email ?? ""}
      displayName={household.displayName ?? ""}
      timezone={household.timezone}
      units={household.units}
      timezones={timezones}
      today={today}
      earliest={addYears(today, -MAX_AGE_YEARS)}
    />
  );
}
