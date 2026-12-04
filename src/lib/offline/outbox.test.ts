import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Activity } from "@/lib/activity";
import type { ActionResult } from "@/lib/actions/activities";
import { applyOutbox, enqueue, queuedActivity, readOutbox, type OutboxItem } from "./outbox";
import { flushOutbox } from "./sync";

// The real server actions need a request; the sync tests pass their own sender.
vi.mock("@/lib/actions/activities", () => ({ logActivity: vi.fn(), stopActivity: vi.fn() }));

const TZ = "Europe/London";
const DAY_START = "2026-12-04T00:00:00.000Z"; // London is on UTC in December

const sleep = (id: string, started: string, ended: string | null = null): Activity => ({
  id,
  type: "sleep",
  started_at: started,
  ended_at: ended,
  note: null,
  details: { location: "crib" },
});

let n = 0;
function logItem(time: string, loggedAt: string, extra: Partial<OutboxItem> = {}): OutboxItem {
  n++;
  return {
    kind: "log",
    key: `k${n}`,
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    loggedAt,
    attempts: 0,
    input: {
      type: "nappy",
      time,
      durationMin: null,
      note: "",
      details: { contents: "wet" },
    },
    ...extra,
  } as OutboxItem;
}

describe("queuedActivity", () => {
  it("uses the time Save was tapped, not the time it syncs, to pick the day", () => {
    // Logged "23:50" at 23:52 on 4 Dec; however late it syncs, it's still the 4th.
    const item = logItem("23:50", "2026-12-04T23:52:00.000Z");
    expect(queuedActivity(item as never, TZ).started_at).toBe("2026-12-04T23:50:00.000Z");
  });

  it("puts a time later than Save on the day before", () => {
    const item = logItem("23:50", "2026-12-05T00:10:00.000Z");
    expect(queuedActivity(item as never, TZ).started_at).toBe("2026-12-04T23:50:00.000Z");
  });
});

describe("applyOutbox", () => {
  it("adds queued entries, newest first", () => {
    const server = [sleep("s1", "2026-12-04T08:00:00.000Z", "2026-12-04T09:00:00.000Z")];
    const list = applyOutbox(server, [logItem("10:00", "2026-12-04T10:01:00.000Z")], TZ, DAY_START);
    expect(list.map((a) => a.type)).toEqual(["nappy", "sleep"]);
  });

  it("doesn't duplicate an entry the server already has", () => {
    const item = logItem("10:00", "2026-12-04T10:01:00.000Z");
    const synced = { ...queuedActivity(item as never, TZ) };
    expect(applyOutbox([synced], [item], TZ, DAY_START)).toHaveLength(1);
  });

  it("applies a queued stop, including to an entry that's only on the phone", () => {
    const start: OutboxItem = {
      ...logItem("10:00", "2026-12-04T10:00:30.000Z"),
      input: { type: "sleep", time: "10:00", durationMin: null, note: "", details: { location: "arms" } },
    } as OutboxItem;
    const stop: OutboxItem = {
      kind: "stop",
      key: "stop1",
      id: start.id,
      endedAt: "2026-12-04T11:00:00.000Z",
      attempts: 0,
    };
    const [a] = applyOutbox([], [start, stop], TZ, DAY_START);
    expect(a.ended_at).toBe("2026-12-04T11:00:00.000Z");
  });

  it("starting a queued timer stops the running one, as the server will", () => {
    const running = sleep("s1", "2026-12-04T08:00:00.000Z");
    const start = {
      ...logItem("10:00", "2026-12-04T10:00:30.000Z"),
      input: { type: "sleep", time: "10:00", durationMin: null, note: "", details: { location: "crib" } },
    } as OutboxItem;
    const list = applyOutbox([running], [start], TZ, DAY_START);
    expect(list.find((a) => a.id === "s1")?.ended_at).toBe("2026-12-04T10:00:00.000Z");
  });

  it("leaves off a queued entry from yesterday that isn't running", () => {
    const yesterday = logItem("23:50", "2026-12-03T23:51:00.000Z");
    expect(applyOutbox([], [yesterday], TZ, DAY_START)).toEqual([]);
  });
});

describe("flushOutbox", () => {
  const USER = "user-1";

  beforeEach(() => {
    const mem = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      key: (i: number) => [...mem.keys()][i] ?? null,
      get length() {
        return mem.size;
      },
    };
    vi.stubGlobal("window", { localStorage });
  });
  afterEach(() => vi.unstubAllGlobals());

  const queue = (...items: OutboxItem[]) => items.forEach((i) => enqueue(USER, i));

  it("sends everything in order and empties the queue", async () => {
    const a = logItem("10:00", "2026-12-04T10:01:00.000Z");
    const b = logItem("10:05", "2026-12-04T10:06:00.000Z");
    queue(a, b);
    const sent: string[] = [];
    const state = await flushOutbox(USER, {}, async (i) => {
      sent.push(i.key);
      return { ok: true };
    });
    expect(state).toBe("idle");
    expect(sent).toEqual([a.key, b.key]);
    expect(readOutbox(USER)).toEqual([]);
  });

  it("keeps everything when there's no connection", async () => {
    queue(logItem("10:00", "2026-12-04T10:01:00.000Z"));
    const state = await flushOutbox(USER, {}, async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(state).toBe("offline");
    expect(readOutbox(USER)).toHaveLength(1);
  });

  it("keeps everything while signed out, without using up retries", async () => {
    queue(logItem("10:00", "2026-12-04T10:01:00.000Z"));
    const signedOut: ActionResult = { ok: false, error: "Please sign in again.", retry: true, signedOut: true };
    for (let i = 0; i < 10; i++) {
      expect(await flushOutbox(USER, {}, async () => signedOut)).toBe("signed-out");
    }
    expect(readOutbox(USER)[0].attempts).toBe(0);
  });

  it("drops an entry the server refuses for good, tells the parent, and carries on", async () => {
    const bad = logItem("10:00", "2026-12-04T10:01:00.000Z");
    const good = logItem("10:05", "2026-12-04T10:06:00.000Z");
    queue(bad, good);
    const dropped: string[] = [];
    await flushOutbox(USER, { onDropped: (m) => dropped.push(m) }, async (i) =>
      i.key === bad.key ? { ok: false, error: "Choose wet, dirty or both." } : { ok: true },
    );
    expect(dropped).toEqual(["Choose wet, dirty or both."]);
    expect(readOutbox(USER)).toEqual([]);
  });

  it("retries a temporary server error a few times, then gives up", async () => {
    queue(logItem("10:00", "2026-12-04T10:01:00.000Z"));
    const flaky: ActionResult = { ok: false, error: "Couldn't save that. Please try again.", retry: true };
    const dropped: string[] = [];
    for (let i = 0; i < 4; i++) {
      expect(await flushOutbox(USER, {}, async () => flaky)).toBe("offline");
    }
    expect(readOutbox(USER)[0].attempts).toBe(4);
    await flushOutbox(USER, { onDropped: (m) => dropped.push(m) }, async () => flaky);
    expect(readOutbox(USER)).toEqual([]);
    expect(dropped).toHaveLength(1);
  });

  it("shares one send between overlapping calls", async () => {
    queue(logItem("10:00", "2026-12-04T10:01:00.000Z"));
    let calls = 0;
    const send = async (): Promise<ActionResult> => {
      calls++;
      return { ok: true };
    };
    await Promise.all([flushOutbox(USER, {}, send), flushOutbox(USER, {}, send)]);
    expect(calls).toBe(1);
  });
});
