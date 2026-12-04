import { describe, expect, it } from "vitest";
import type { Activity, FeedDetails, NappyDetails } from "./activity";
import { summarizeDay } from "./summary";

// A day in London (winter, so local time = UTC). "Now" is 18:00.
const DAY_START = "2026-12-04T00:00:00.000Z";
const NOW = Date.parse("2026-12-04T18:00:00Z");
const at = (hhmm: string, day = "2026-12-04") => `${day}T${hhmm}:00.000Z`;

let id = 0;
const feed = (start: string, details: Partial<FeedDetails> = {}, end: string | null = null): Activity => ({
  id: String(++id), type: "feed", started_at: start, ended_at: end, note: null,
  details: { method: "breast", side: null, amount_ml: null, ...details },
});
const sleep = (start: string, end: string | null): Activity => ({
  id: String(++id), type: "sleep", started_at: start, ended_at: end, note: null, details: { location: null },
});
const nappy = (start: string, contents: NappyDetails["contents"]): Activity => ({
  id: String(++id), type: "nappy", started_at: start, ended_at: null, note: null, details: { contents },
});

// Newest first, as the app passes them.
const busyDay: Activity[] = [
  sleep(at("16:30"), null), // still going: 16:30 → 18:00 = 90m
  feed(at("15:20"), { method: "bottle", amount_ml: 90 }),
  nappy(at("12:00"), "both"),
  feed(at("10:20"), { method: "bottle" }), // bottle with no amount
  sleep(at("08:00"), at("08:45")), // 45m
  feed(at("07:40"), { side: "left" }, at("08:00")),
  nappy(at("06:00"), "dirty"),
  feed(at("05:00"), { method: "formula", amount_ml: 120 }),
  nappy(at("04:40"), "wet"),
  sleep(at("03:00"), at("04:30")), // 90m
  nappy(at("02:10"), "wet"),
  feed(at("02:00"), { side: "right" }, at("02:20")),
  // From yesterday — must not count today:
  sleep(at("22:00", "2026-12-03"), at("01:00")),
  feed(at("23:30", "2026-12-03"), { method: "bottle", amount_ml: 150 }),
];

describe("summarizeDay — busy day", () => {
  const s = summarizeDay(busyDay, DAY_START, NOW, "metric");

  it("feeds: count, average gap between starts, bottle total", () => {
    // 5 feeds today: 02:00, 05:00, 07:40, 10:20, 15:20.
    // Average gap = (15:20 − 02:00) / 4 = 800m / 4 = 200m = 3h 20m.
    // Bottle total = 120 + 90 = 210 ml (the bottle with no amount adds nothing;
    // yesterday's 150 ml is excluded).
    expect(s.feeds).toBe("5 feeds today, averaging every 3h 20m. 210 ml from bottles.");
  });

  it("sleep: count, total incl. the running one up to now, longest", () => {
    // 3 sleeps started today: 90m + 45m + 90m (running, to 18:00) = 225m = 3h 45m.
    // Longest = 90m = 1h 30m. Last night's 22:00–01:00 sleep is excluded.
    expect(s.sleep).toBe("3 naps totalling 3h 45m, longest 1h 30m, including one still going.");
  });

  it("nappies: count and breakdown", () => {
    expect(s.nappies).toBe("4 nappies: 2 wet, 1 dirty, 1 wet + dirty.");
  });

  it("shows bottle totals in fl oz for imperial units", () => {
    // 210 ml / 29.5735 = 7.10 fl oz
    expect(summarizeDay(busyDay, DAY_START, NOW, "imperial").feeds).toBe(
      "5 feeds today, averaging every 3h 20m. 7.1 fl oz from bottles.",
    );
  });

  it("gives the same answer whatever order the entries come in", () => {
    expect(summarizeDay([...busyDay].reverse(), DAY_START, NOW, "metric")).toEqual(s);
  });
});

describe("summarizeDay — quiet days", () => {
  it("nothing logged", () => {
    expect(summarizeDay([], DAY_START, NOW, "metric")).toEqual({
      feeds: "No feeds logged yet.",
      sleep: "No sleep logged yet.",
      nappies: "No nappies logged yet.",
    });
  });

  it("only yesterday's entries → nothing today", () => {
    const s = summarizeDay(busyDay.slice(-2), DAY_START, NOW, "metric");
    expect(s.feeds).toBe("No feeds logged yet.");
    expect(s.sleep).toBe("No sleep logged yet.");
  });

  it("one of each", () => {
    const s = summarizeDay(
      [feed(at("09:00")), sleep(at("17:35"), null), nappy(at("10:00"), "wet")],
      DAY_START,
      NOW,
      "metric",
    );
    expect(s.feeds).toBe("1 feed today.");
    expect(s.sleep).toBe("1 nap, 25m so far and still going."); // 17:35 → 18:00
    expect(s.nappies).toBe("1 nappy (wet).");
  });

  it("one finished nap", () => {
    const s = summarizeDay([sleep(at("13:00"), at("14:10"))], DAY_START, NOW, "metric");
    expect(s.sleep).toBe("1 nap totalling 1h 10m.");
  });

  it("two finished naps, none running", () => {
    const s = summarizeDay(
      [sleep(at("13:00"), at("14:00")), sleep(at("09:00"), at("09:30"))],
      DAY_START,
      NOW,
      "metric",
    );
    expect(s.sleep).toBe("2 naps totalling 1h 30m, longest 1h.");
  });

  it("two feeds 2h 15m apart", () => {
    const s = summarizeDay([feed(at("11:15")), feed(at("09:00"))], DAY_START, NOW, "metric");
    expect(s.feeds).toBe("2 feeds today, averaging every 2h 15m.");
  });
});
