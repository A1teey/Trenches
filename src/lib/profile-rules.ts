/** Validation for baby and parent profile fields (shared, no server imports). */

import { addYears, isValidDate } from "./dates";

export const FEEDING_METHODS = ["breast", "formula", "mixed"] as const;
export type FeedingMethod = (typeof FEEDING_METHODS)[number];

export const MAX_BABY_NAME = 50;
export const MAX_AGE_YEARS = 5;
export const MAX_DISPLAY_NAME = 50;

export type BabyFields = {
  name: string;
  date_of_birth: string;
  feeding_method: FeedingMethod | null;
};

/**
 * Check baby details. `today` is the parent's local date, so a late-evening
 * birth isn't rejected as being in the future.
 */
export function validateBaby(
  raw: { name: unknown; date_of_birth: unknown; feeding_method: unknown },
  today: string,
): BabyFields | string {
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  const dob = typeof raw.date_of_birth === "string" ? raw.date_of_birth : "";
  const feeding = typeof raw.feeding_method === "string" ? raw.feeding_method : "";

  if (!name) return "Enter your baby's name.";
  if (name.length > MAX_BABY_NAME) return `Keep the name under ${MAX_BABY_NAME} characters.`;
  if (!isValidDate(dob)) return "Enter your baby's date of birth.";
  if (dob > today) return "The date of birth can't be in the future.";
  if (dob < addYears(today, -MAX_AGE_YEARS)) {
    return "Check the date of birth — Trenches is built for babies and toddlers.";
  }

  return {
    name,
    date_of_birth: dob,
    feeding_method: (FEEDING_METHODS as readonly string[]).includes(feeding)
      ? (feeding as FeedingMethod)
      : null,
  };
}

/** A real IANA timezone name (e.g. "Europe/London"), or null. */
export function validTimezone(tz: unknown): string | null {
  if (typeof tz !== "string" || !tz) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: tz }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}
