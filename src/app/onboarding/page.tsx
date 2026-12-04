import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getHousehold } from "@/lib/data/household";
import { addYears, todayIn } from "@/lib/dates";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Add your baby · Trenches" };

export default function OnboardingPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <p className="mb-8 text-center text-2xl font-bold tracking-tight">Trenches</p>
        <Suspense fallback={<p className="text-center opacity-60">Loading…</p>}>
          <Gate />
        </Suspense>
      </div>
    </main>
  );
}

/** First run only: anyone who already has a baby goes straight to the app. */
async function Gate() {
  const household = await getHousehold();
  if (!household) redirect("/login");
  if (household.baby) redirect("/");

  const today = todayIn(household.timezone);
  return <OnboardingForm today={today} earliest={addYears(today, -5)} />;
}
