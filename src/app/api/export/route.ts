import type { NextRequest } from "next/server";
import { getHousehold } from "@/lib/data/household";
import { getAllActivities } from "@/lib/data/activities";
import { todayIn } from "@/lib/dates";
import { toCsv, toJson } from "@/lib/export";

/**
 * GET /api/export?format=json|csv — download everything the signed-in parent
 * has logged. Signed-out requests are redirected to /login by proxy.ts, and
 * RLS limits every query to the caller's own rows.
 */
export async function GET(request: NextRequest) {
  const household = await getHousehold();
  if (!household) return new Response("Not signed in", { status: 401 });

  const format = request.nextUrl.searchParams.get("format") === "csv" ? "csv" : "json";
  const activities = household.baby ? await getAllActivities(household.baby.id) : [];
  const now = new Date();
  const filename = `trenches-export-${todayIn(household.timezone, now)}.${format}`;

  const body =
    format === "csv"
      ? toCsv(activities, household.timezone)
      : toJson(
          {
            email: household.email,
            displayName: household.displayName,
            timezone: household.timezone,
            units: household.units,
            baby: household.baby && {
              name: household.baby.name,
              date_of_birth: household.baby.date_of_birth,
              feeding_method: household.baby.feeding_method,
            },
            activities,
          },
          now,
        );

  return new Response(body, {
    headers: {
      "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
