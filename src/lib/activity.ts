/**
 * Activity types and rules shared by server and browser (no server imports).
 * `details` shapes per SPEC.md section 4, also enforced by a DB check constraint.
 */

export type FeedDetails = {
  method: "breast" | "bottle" | "formula";
  side: "left" | "right" | "both" | null;
  amount_ml: number | null;
};
export type SleepDetails = { location: "crib" | "arms" | "stroller" | "other" | null };
export type NappyDetails = { contents: "wet" | "dirty" | "both" };

type Base = {
  id: string;
  started_at: string; // ISO timestamp
  ended_at: string | null; // null while in progress (timed activities only)
  note: string | null;
};

export type Activity =
  | (Base & { type: "feed"; details: FeedDetails })
  | (Base & { type: "sleep"; details: SleepDetails })
  | (Base & { type: "nappy"; details: NappyDetails });

export type ActivityType = Activity["type"];

export const FEED_METHODS = ["breast", "bottle", "formula"] as const;
export const FEED_SIDES = ["left", "right", "both"] as const;
export const SLEEP_LOCATIONS = ["crib", "arms", "stroller", "other"] as const;
export const NAPPY_CONTENTS = ["wet", "dirty", "both"] as const;

/**
 * Only sleeps and breastfeeds have a duration and can be left running.
 * Nappies and bottle/formula feeds are one-off events with no end time.
 */
export function isTimed(type: ActivityType, details: Activity["details"]): boolean {
  return type === "sleep" || (type === "feed" && (details as FeedDetails).method === "breast");
}

export function isRunning(a: Activity): boolean {
  return a.ended_at === null && isTimed(a.type, a.details);
}

/** Today's counts. Only activities that started today count (not carry-overs). */
export function countToday(activities: Activity[], dayStartIso: string) {
  const startMs = Date.parse(dayStartIso);
  const today = activities.filter((a) => Date.parse(a.started_at) >= startMs);
  return {
    feeds: today.filter((a) => a.type === "feed").length,
    naps: today.filter((a) => a.type === "sleep").length,
    nappies: today.filter((a) => a.type === "nappy").length,
  };
}

export const ML_PER_FL_OZ = 29.5735;

export type Units = "metric" | "imperial";

/** Amounts are stored in ml; shown in the parent's units. */
export function formatAmount(ml: number, units: Units): string {
  if (units === "imperial") return `${(ml / ML_PER_FL_OZ).toFixed(1)} fl oz`;
  return `${Math.round(ml)} ml`;
}
