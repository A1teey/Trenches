import type { ReactNode } from "react";
import type { Activity } from "@/lib/activity";
import { formatClock } from "@/lib/dates";
import { describe, type Units } from "@/components/today/describe";

export const ICON = { feed: "🍼", sleep: "🌙", nappy: "🧷" } as const;
export const TINT = {
  feed: "bg-amber-100 dark:bg-amber-950",
  sleep: "bg-indigo-100 dark:bg-indigo-950",
  nappy: "bg-emerald-100 dark:bg-emerald-950",
} as const;

/**
 * One timeline entry. With `onSelect` the whole row is a button (History:
 * tap to edit). `footer` renders below, outside that button (e.g. Stop).
 */
export function ActivityRow({
  activity: a,
  units,
  timeZone,
  nowMs,
  onSelect,
  footer,
  pending = false,
}: {
  activity: Activity;
  units: Units;
  timeZone: string;
  nowMs: number;
  onSelect?: () => void;
  footer?: ReactNode;
  /** Saved on this phone but not yet on the server: shown faded. */
  pending?: boolean;
}) {
  const { title, detail, inProgress } = describe(a, units, nowMs);

  const body = (
    <span className="flex items-start gap-3">
      <span
        aria-hidden
        className={`flex size-10 shrink-0 items-center justify-center rounded-full text-lg ${TINT[a.type]}`}
      >
        {ICON[a.type]}
      </span>
      <span className="block min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-semibold">
            {title}
            {inProgress && (
              <span className="ml-2 rounded-full bg-indigo-600 px-2 py-0.5 align-middle text-xs font-medium text-white">
                Now
              </span>
            )}
          </span>
          <time dateTime={a.started_at} className="shrink-0 text-sm tabular-nums opacity-70">
            {formatClock(a.started_at, timeZone)}
          </time>
        </span>
        {detail && <span className="block text-sm opacity-70">{detail}</span>}
        {pending && <span className="block text-xs opacity-60">Saved on this phone · not synced yet</span>}
        {a.note && <span className="mt-1 block truncate text-sm italic opacity-60">{a.note}</span>}
      </span>
    </span>
  );

  return (
    <li
      className={`rounded-2xl border border-black/10 dark:border-white/15 ${pending ? "opacity-60" : ""}`}
    >
      {onSelect && !pending ? (
        <button
          type="button"
          onClick={onSelect}
          aria-haspopup="dialog"
          className="block w-full rounded-2xl p-3 text-left transition active:bg-black/5 dark:active:bg-white/10"
        >
          {body}
        </button>
      ) : (
        <div className="p-3">{body}</div>
      )}
      {footer && <div className="px-3 pb-3 pl-16">{footer}</div>}
    </li>
  );
}
