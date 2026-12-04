import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { addYears, todayIn } from "@/lib/dates";
import { SettingsView } from "@/app/settings/settings-view";

/**
 * Development-only preview of Settings with sample details. Returns 404 in
 * production. Saving shows the server's "sign in" redirect, since there's no session.
 */
export default function DevSettingsPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <Preview />
    </Suspense>
  );
}

async function Preview() {
  await connection();
  const today = todayIn("Europe/London");
  return (
    <SettingsView
      baby={{ id: "sample", name: "Sample Baby", date_of_birth: addYears(today, 0), feeding_method: "mixed" }}
      email="parent@example.com"
      displayName=""
      timezone="Europe/London"
      units="metric"
      timezones={Intl.supportedValuesOf("timeZone")}
      today={today}
      earliest={addYears(today, -5)}
    />
  );
}
