import { createClient } from "@/lib/supabase/server";
import { addDays, startOfDayUtc } from "@/lib/dates";
import type { Activity, ActivityType } from "@/lib/activity";

export const ACTIVITY_COLUMNS = "id, type, started_at, ended_at, details, note";

/**
 * Activities for the parent's "today" (local midnight to midnight in their
 * timezone), plus anything still running from earlier — e.g. a sleep that
 * started last night. Newest first.
 */
export async function getTodayActivities(
  babyId: string,
  today: string,
  timeZone: string,
): Promise<Activity[]> {
  const start = startOfDayUtc(today, timeZone).toISOString();
  const end = startOfDayUtc(addDays(today, 1), timeZone).toISOString();

  const supabase = await createClient();
  const [todays, ongoing] = await Promise.all([
    supabase
      .from("activities")
      .select(ACTIVITY_COLUMNS)
      .eq("baby_id", babyId)
      .gte("started_at", start)
      .lt("started_at", end)
      .order("started_at", { ascending: false }),
    // Only timed activities can be running: sleeps and breastfeeds. Look back
    // two days so a forgotten timer still shows, without dredging up old ones.
    supabase
      .from("activities")
      .select(ACTIVITY_COLUMNS)
      .eq("baby_id", babyId)
      .is("ended_at", null)
      .or("type.eq.sleep,and(type.eq.feed,details->>method.eq.breast)")
      .lt("started_at", start)
      .gte("started_at", new Date(Date.parse(start) - 2 * 86_400_000).toISOString())
      .order("started_at", { ascending: false }),
  ]);
  if (todays.error) throw todays.error;
  if (ongoing.error) throw ongoing.error;

  return [...(todays.data as Activity[]), ...(ongoing.data as Activity[])];
}

/** Every activity for the baby, oldest first (pages past the 1,000-row API limit). */
export async function getAllActivities(babyId: string): Promise<Activity[]> {
  const supabase = await createClient();
  const PAGE = 1000;
  const all: Activity[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("activities")
      .select(ACTIVITY_COLUMNS)
      .eq("baby_id", babyId)
      .order("started_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data as Activity[]));
    if (data.length < PAGE) return all;
  }
}

const MAX_HISTORY_ROWS = 2000;

/**
 * The last `days` local days of activities (today included), newest first,
 * optionally one type only. `hasEarlier` says whether older entries exist.
 */
export async function getHistory(
  babyId: string,
  today: string,
  timeZone: string,
  days: number,
  type: ActivityType | null,
): Promise<{ activities: Activity[]; hasEarlier: boolean }> {
  const start = startOfDayUtc(addDays(today, -(days - 1)), timeZone).toISOString();
  const end = startOfDayUtc(addDays(today, 1), timeZone).toISOString();

  const supabase = await createClient();
  let range = supabase
    .from("activities")
    .select(ACTIVITY_COLUMNS)
    .eq("baby_id", babyId)
    .gte("started_at", start)
    .lt("started_at", end)
    .order("started_at", { ascending: false })
    .limit(MAX_HISTORY_ROWS);
  let earlier = supabase
    .from("activities")
    .select("id")
    .eq("baby_id", babyId)
    .lt("started_at", start)
    .limit(1);
  if (type) {
    range = range.eq("type", type);
    earlier = earlier.eq("type", type);
  }

  const [rows, older] = await Promise.all([range, earlier]);
  if (rows.error) throw rows.error;
  if (older.error) throw older.error;

  return { activities: rows.data as Activity[], hasEarlier: (older.data?.length ?? 0) > 0 };
}
