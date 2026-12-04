import { describe, expect, it } from "vitest";
import {
  addDays,
  addYears,
  daysBetween,
  formatAge,
  formatClock,
  formatDuration,
  formatLongDate,
  isValidClock,
  isValidDate,
  resolveLoggedTime,
  startOfDayUtc,
  todayIn,
  zonedTimeToUtc,
} from "./dates";

const iso = (d: Date) => d.toISOString();

describe("formatAge", () => {
  it.each([
    ["2026-12-04", "2026-12-04", "Born today"],
    ["2026-12-03", "2026-12-04", "1 day"],
    ["2026-11-28", "2026-12-04", "6 days"],
    ["2026-11-27", "2026-12-04", "1 week"],
    ["2026-11-10", "2026-12-04", "3 weeks, 3 days"],
    ["2026-09-12", "2026-12-04", "11 weeks, 6 days"], // day 83
    ["2026-09-11", "2026-12-04", "2 months, 23 days"], // day 84 → months
    ["2026-09-10", "2026-12-04", "2 months, 24 days"],
    ["2026-08-04", "2026-12-04", "4 months"],
    ["2026-01-31", "2026-02-28", "4 weeks"],
    ["2025-01-31", "2025-04-30", "3 months"], // month-end clamp
    ["2025-01-31", "2025-04-29", "2 months, 29 days"],
    ["2024-12-04", "2026-12-04", "2 years"],
    ["2024-02-29", "2026-03-01", "2 years"],
    ["2024-10-15", "2026-12-04", "2 years, 1 month"],
    ["2026-12-05", "2026-12-04", "Not born yet"],
  ])("%s → %s is %s", (dob, today, want) => {
    expect(formatAge(dob, today)).toBe(want);
  });
});

describe("date validation and arithmetic", () => {
  it("validates dates and clock times", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2024-02-29")).toBe(true);
    expect(isValidDate("26-1-1")).toBe(false);
    expect(isValidClock("09:30")).toBe(true);
    expect(isValidClock("23:59")).toBe(true);
    expect(isValidClock("24:00")).toBe(false);
    expect(isValidClock("9:30")).toBe(false);
  });

  it("adds days and years", () => {
    expect(addYears("2024-02-29", -1)).toBe("2023-02-28");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2); // across UK DST change
  });
});

describe("timezones", () => {
  it("finds today's date in a timezone", () => {
    // 23:30 UTC on Dec 4 is already Dec 5 in Auckland
    const t = new Date("2026-12-04T23:30:00Z");
    expect(todayIn("Europe/London", t)).toBe("2026-12-04");
    expect(todayIn("Pacific/Auckland", t)).toBe("2026-12-05");
    expect(todayIn("America/Los_Angeles", t)).toBe("2026-12-04");
    expect(todayIn("Not/AZone", t)).toBe("2026-12-04");
  });

  it.each([
    ["2026-12-04", "Europe/London", "2026-12-04T00:00:00.000Z"],
    ["2026-07-01", "Europe/London", "2026-06-30T23:00:00.000Z"],
    ["2026-03-29", "Europe/London", "2026-03-29T00:00:00.000Z"], // clocks go forward at 01:00 UTC
    ["2026-03-30", "Europe/London", "2026-03-29T23:00:00.000Z"],
    ["2026-10-25", "Europe/London", "2026-10-24T23:00:00.000Z"],
    ["2026-12-05", "Pacific/Auckland", "2026-12-04T11:00:00.000Z"],
    ["2026-03-08", "America/Los_Angeles", "2026-03-08T08:00:00.000Z"],
    ["2026-03-09", "America/Los_Angeles", "2026-03-09T07:00:00.000Z"],
    ["2026-12-04", "Asia/Kolkata", "2026-12-03T18:30:00.000Z"],
    ["2026-12-04", "UTC", "2026-12-04T00:00:00.000Z"],
  ])("local midnight of %s in %s is %s", (date, tz, want) => {
    expect(iso(startOfDayUtc(date, tz))).toBe(want);
  });

  it("converts wall-clock times to UTC", () => {
    expect(iso(zonedTimeToUtc("2026-12-04", "14:05", "Europe/London"))).toBe("2026-12-04T14:05:00.000Z");
    expect(iso(zonedTimeToUtc("2026-07-01", "14:05", "Europe/London"))).toBe("2026-07-01T13:05:00.000Z");
    expect(iso(zonedTimeToUtc("2026-12-05", "09:00", "Pacific/Auckland"))).toBe("2026-12-04T20:00:00.000Z");
    expect(iso(zonedTimeToUtc("2026-12-04", "09:00", "America/Los_Angeles"))).toBe("2026-12-04T17:00:00.000Z");
  });

  it("resolves a logged clock time to today, or yesterday if it would be in the future", () => {
    const now = new Date("2026-12-05T00:10:00Z"); // 00:10 in London
    expect(iso(resolveLoggedTime("00:05", "Europe/London", now))).toBe("2026-12-05T00:05:00.000Z");
    expect(iso(resolveLoggedTime("00:11", "Europe/London", now))).toBe("2026-12-05T00:11:00.000Z"); // 1m slack
    expect(iso(resolveLoggedTime("23:50", "Europe/London", now))).toBe("2026-12-04T23:50:00.000Z");
    expect(iso(resolveLoggedTime("00:12", "Europe/London", now))).toBe("2026-12-04T00:12:00.000Z");
  });
});

describe("formatting", () => {
  it("formats clock times in the parent's timezone", () => {
    expect(formatClock("2026-07-01T13:05:00Z", "Europe/London")).toBe("14:05");
    expect(formatClock("2026-12-04T23:30:00Z", "Pacific/Auckland")).toBe("12:30");
  });

  it("formats durations", () => {
    expect(formatDuration(0)).toBe("<1m");
    expect(formatDuration(45 * 60_000)).toBe("45m");
    expect(formatDuration(80 * 60_000)).toBe("1h 20m");
    expect(formatDuration(120 * 60_000)).toBe("2h");
    expect(formatDuration(89.6 * 60_000)).toBe("1h 30m");
  });

  it("formats long dates", () => {
    expect(formatLongDate("2026-12-04")).toBe("Friday 4 December");
  });
});
