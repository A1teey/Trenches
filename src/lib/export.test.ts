import { describe, expect, it } from "vitest";
import type { Activity } from "./activity";
import { csvCell, toCsv, toJson } from "./export";

const activities: Activity[] = [
  {
    id: "n1", type: "nappy", started_at: "2026-07-01T09:00:00.000Z", ended_at: null,
    note: '=HYPERLINK("http://evil")', details: { contents: "both" },
  },
  {
    id: "f1", type: "feed", started_at: "2026-07-01T05:30:00.000Z", ended_at: "2026-07-01T05:50:00.000Z",
    note: "Left, then right\nsleepy", details: { method: "breast", side: "both", amount_ml: null },
  },
  {
    id: "s1", type: "sleep", started_at: "2026-06-30T23:15:00.000Z", ended_at: null,
    note: null, details: { location: "crib" },
  },
  {
    id: "b1", type: "feed", started_at: "2026-07-01T12:00:00.000Z", ended_at: null,
    note: null, details: { method: "bottle", side: null, amount_ml: 120 },
  },
];

describe("csvCell", () => {
  it("leaves plain values alone", () => {
    expect(csvCell("wet")).toBe("wet");
    expect(csvCell(120)).toBe("120");
    expect(csvCell(null)).toBe("");
  });
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("a, b")).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });
  it("defuses spreadsheet formulas in text", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+44 123")).toBe("'+44 123");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell(-5)).toBe("-5"); // real numbers are fine
  });
});

describe("toCsv", () => {
  // London in summer: local = UTC + 1h
  const csv = toCsv(activities, "Europe/London");
  const lines = csv.replace(/^﻿/, "").trimEnd().split("\r\n");

  it("starts with a BOM and a header row", () => {
    expect(csv.startsWith("﻿")).toBe(true);
    expect(lines[0]).toBe(
      "type,local_date,local_start,local_end,duration_minutes,feed_method,feed_side,amount_ml,sleep_location,nappy_contents,note,started_at_utc,ended_at_utc,id",
    );
  });

  it("lists rows oldest first, with local dates and times", () => {
    // 23:15 UTC on 30 June is 00:15 on 1 July in London
    expect(lines[1]).toBe("sleep,2026-07-01,00:15,,,,,,crib,,,2026-06-30T23:15:00.000Z,,s1");
    expect(csv).toContain(
      'feed,2026-07-01,06:30,06:50,20,breast,both,,,,"Left, then right\nsleepy",2026-07-01T05:30:00.000Z,2026-07-01T05:50:00.000Z,f1',
    );
  });

  it("includes bottle amounts and defuses formula-looking notes", () => {
    expect(csv).toContain("feed,2026-07-01,13:00,,,bottle,,120,,,,2026-07-01T12:00:00.000Z,,b1");
    expect(csv).toContain(`nappy,2026-07-01,10:00,,,,,,,both,"'=HYPERLINK(""http://evil"")"`);
  });

  it("has one row per activity", () => {
    // The breastfeed note contains a line break inside quotes, so count records by id.
    expect(["s1", "f1", "n1", "b1"].every((id) => csv.includes(`,${id}\r\n`))).toBe(true);
  });
});

describe("toJson", () => {
  it("includes account, baby and all activities oldest first", () => {
    const json = JSON.parse(
      toJson(
        {
          email: "parent@example.com",
          displayName: null,
          timezone: "Europe/London",
          units: "metric",
          baby: { name: "Robin", date_of_birth: "2026-06-01", feeding_method: "mixed" },
          activities,
        },
        new Date("2026-07-02T08:00:00Z"),
      ),
    );
    expect(json.exported_at).toBe("2026-07-02T08:00:00.000Z");
    expect(json.account).toEqual({ email: "parent@example.com", display_name: null, timezone: "Europe/London", units: "metric" });
    expect(json.baby.name).toBe("Robin");
    expect(json.activities.map((a: Activity) => a.id)).toEqual(["s1", "f1", "n1", "b1"]);
    expect(json.activities[3].details).toEqual({ method: "bottle", side: null, amount_ml: 120 });
  });
});
