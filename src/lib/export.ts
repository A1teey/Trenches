/** Data export (SPEC.md 5.7): everything the parent has logged, as JSON or CSV. */

import type { Activity } from "./activity";
import { formatClock, todayIn } from "./dates";

export type ExportData = {
  email: string | undefined;
  displayName: string | null;
  timezone: string;
  units: "metric" | "imperial";
  baby: { name: string; date_of_birth: string; feeding_method: string | null } | null;
  activities: Activity[]; // any order
};

const chronological = (list: Activity[]) =>
  [...list].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));

export function toJson(data: ExportData, exportedAt: Date): string {
  return JSON.stringify(
    {
      exported_at: exportedAt.toISOString(),
      account: {
        email: data.email ?? null,
        display_name: data.displayName,
        timezone: data.timezone,
        units: data.units,
      },
      baby: data.baby,
      activities: chronological(data.activities).map((a) => ({
        id: a.id,
        type: a.type,
        started_at: a.started_at,
        ended_at: a.ended_at,
        details: a.details,
        note: a.note,
      })),
    },
    null,
    2,
  );
}

export const CSV_COLUMNS = [
  "type",
  "local_date",
  "local_start",
  "local_end",
  "duration_minutes",
  "feed_method",
  "feed_side",
  "amount_ml",
  "sleep_location",
  "nappy_contents",
  "note",
  "started_at_utc",
  "ended_at_utc",
  "id",
] as const;

/**
 * One CSV cell. Quotes values containing commas, quotes or line breaks, and
 * defuses text a spreadsheet would run as a formula (=, +, -, @ at the start).
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value == null) return "";
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Activities as CSV, oldest first, with local times in the parent's timezone. */
export function toCsv(activities: Activity[], timeZone: string): string {
  const rows = chronological(activities).map((a) => {
    const d = a.details as Record<string, string | number | null | undefined>;
    const minutes = a.ended_at
      ? Math.round((Date.parse(a.ended_at) - Date.parse(a.started_at)) / 60_000)
      : null;
    const cells: Record<(typeof CSV_COLUMNS)[number], string | number | null | undefined> = {
      type: a.type,
      local_date: todayIn(timeZone, new Date(a.started_at)),
      local_start: formatClock(a.started_at, timeZone),
      local_end: a.ended_at ? formatClock(a.ended_at, timeZone) : null,
      duration_minutes: minutes,
      feed_method: a.type === "feed" ? d.method : null,
      feed_side: a.type === "feed" ? d.side : null,
      amount_ml: a.type === "feed" ? d.amount_ml : null,
      sleep_location: a.type === "sleep" ? d.location : null,
      nappy_contents: a.type === "nappy" ? d.contents : null,
      note: a.note,
      started_at_utc: a.started_at,
      ended_at_utc: a.ended_at,
      id: a.id,
    };
    return CSV_COLUMNS.map((c) => csvCell(cells[c])).join(",");
  });
  // Leading BOM so Excel reads UTF-8 (accents in names and notes) correctly.
  return `﻿${[CSV_COLUMNS.join(","), ...rows].join("\r\n")}\r\n`;
}
