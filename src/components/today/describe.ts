import { formatAmount, isRunning, type Activity, type Units } from "@/lib/activity";
import { formatDuration } from "@/lib/dates";

export type { Units };

const SIDE = { left: "Left side", right: "Right side", both: "Both sides" } as const;
const LOCATION = { crib: "Cot", arms: "In arms", stroller: "Pram", other: "Elsewhere" } as const;
const CONTENTS = { wet: "Wet", dirty: "Dirty", both: "Wet + dirty" } as const;

/** Title + detail line for a timeline row. `nowMs` is used for in-progress durations. */
export function describe(
  a: Activity,
  units: Units,
  nowMs: number,
): { title: string; detail: string; inProgress: boolean } {
  const inProgress = isRunning(a);
  const duration = a.ended_at
    ? formatDuration(Date.parse(a.ended_at) - Date.parse(a.started_at))
    : null;
  const join = (...parts: (string | null | undefined | false)[]) =>
    parts.filter(Boolean).join(" · ");

  switch (a.type) {
    case "feed": {
      const d = a.details;
      const title = d.method === "breast" ? "Breastfeed" : d.method === "bottle" ? "Bottle" : "Formula";
      const detail = join(
        d.side && SIDE[d.side],
        d.amount_ml != null && formatAmount(d.amount_ml, units),
        duration,
        inProgress && "In progress",
      );
      return { title, detail, inProgress };
    }
    case "sleep": {
      const d = a.details;
      const detail = join(
        inProgress
          ? `Asleep ${formatDuration(nowMs - Date.parse(a.started_at))} so far`
          : duration,
        d.location && LOCATION[d.location],
      );
      return { title: "Sleep", detail, inProgress };
    }
    case "nappy":
      return { title: "Nappy", detail: CONTENTS[a.details.contents], inProgress: false };
  }
}
