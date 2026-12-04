/**
 * Date-only helpers. Dates are "YYYY-MM-DD" strings (as Postgres `date`
 * returns them) and are compared as UTC midnights, so DST never shifts a day.
 */

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parse(date: string): { y: number; m: number; d: number } | null {
  const match = ISO_DATE.exec(date);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null; // e.g. 2026-02-30
  }
  return { y, m, d };
}

const toMs = ({ y, m, d }: { y: number; m: number; d: number }) => Date.UTC(y, m - 1, d);
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function isValidDate(date: string): boolean {
  return parse(date) !== null;
}

/** Today's date in the given IANA timezone, e.g. "2026-12-04". Falls back to UTC. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "UTC" }).format(now);
  }
}

/** Shift a date by whole years (Feb 29 → Feb 28 in non-leap years). */
export function addYears(date: string, years: number): string {
  const p = parse(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  const y = p.y + years;
  const d = Math.min(p.d, daysInMonth(y, p.m));
  return `${y}-${String(p.m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Shift a date by whole days. */
export function addDays(date: string, days: number): string {
  const p = parse(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  return new Date(toMs(p) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Milliseconds the timezone is ahead of UTC at the given instant. */
function tzOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/**
 * The UTC instant of local midnight at the start of `date` in `timeZone`,
 * e.g. ("2026-07-01", "Europe/London") → 2026-06-30T23:00:00.000Z.
 * Handles DST: the offset is re-checked at the computed instant.
 */
export function startOfDayUtc(date: string, timeZone: string): Date {
  const p = parse(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  const guess = toMs(p);
  const first = guess - tzOffsetMs(guess, timeZone);
  return new Date(guess - tzOffsetMs(first, timeZone));
}

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidClock(time: string): boolean {
  return CLOCK.test(time);
}

/** The UTC instant of a wall-clock time ("HH:mm") on `date` in `timeZone`. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const p = parse(date);
  const c = CLOCK.exec(time);
  if (!p || !c) throw new Error(`Invalid date/time: ${date} ${time}`);
  const guess = Date.UTC(p.y, p.m - 1, p.d, Number(c[1]), Number(c[2]));
  const first = guess - tzOffsetMs(guess, timeZone);
  return new Date(guess - tzOffsetMs(first, timeZone));
}

/**
 * When a parent enters just a clock time, it means the most recent such time:
 * today, or yesterday if that would be in the future (logging 23:50 at 00:10).
 * A minute of slack allows for the form having been open a moment.
 */
export function resolveLoggedTime(time: string, timeZone: string, now: Date = new Date()): Date {
  const today = todayIn(timeZone, now);
  const candidate = zonedTimeToUtc(today, time, timeZone);
  if (candidate.getTime() <= now.getTime() + 60_000) return candidate;
  return zonedTimeToUtc(addDays(today, -1), time, timeZone);
}

/** Clock time in the parent's timezone, e.g. "14:05". */
export function formatClock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Duration in plain language: "45m", "1h 20m", "2h". Rounds to the minute. */
export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60_000));
  if (totalMin < 1) return "<1m";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** e.g. "Friday 4 December". */
export function formatLongDate(date: string): string {
  const p = parse(date);
  if (!p) throw new Error(`Invalid date: ${date}`);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(toMs(p)));
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const a = parse(from);
  const b = parse(to);
  if (!a || !b) throw new Error(`Invalid date: ${from} / ${to}`);
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

/**
 * Baby's age in plain language, e.g. "5 days", "3 weeks, 2 days",
 * "4 months, 10 days", "2 years, 1 month".
 */
export function formatAge(dateOfBirth: string, today: string): string {
  const dob = parse(dateOfBirth);
  const now = parse(today);
  if (!dob || !now) throw new Error(`Invalid date: ${dateOfBirth} / ${today}`);

  const days = daysBetween(dateOfBirth, today);
  if (days < 0) return "Not born yet";
  if (days === 0) return "Born today";
  if (days < 7) return plural(days, "day");

  if (days < 84) {
    const weeks = Math.floor(days / 7);
    const rest = days % 7;
    return rest ? `${plural(weeks, "week")}, ${plural(rest, "day")}` : plural(weeks, "week");
  }

  // Calendar months. Born on the 31st → counts as a month on the last day
  // of a shorter month.
  let months = (now.y - dob.y) * 12 + (now.m - dob.m);
  const isMonthEnd = now.d === daysInMonth(now.y, now.m);
  if (now.d < dob.d && !isMonthEnd) months -= 1;

  if (months >= 24) {
    const years = Math.floor(months / 12);
    const rest = months % 12;
    return rest ? `${plural(years, "year")}, ${plural(rest, "month")}` : plural(years, "year");
  }

  const anchorY = dob.y + Math.floor((dob.m - 1 + months) / 12);
  const anchorM = ((dob.m - 1 + months) % 12) + 1;
  const anchorMs = toMs({ y: anchorY, m: anchorM, d: Math.min(dob.d, daysInMonth(anchorY, anchorM)) });
  const rest = Math.round((toMs(now) - anchorMs) / DAY_MS);
  return rest ? `${plural(months, "month")}, ${plural(rest, "day")}` : plural(months, "month");
}
