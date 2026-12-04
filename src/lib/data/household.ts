import { createClient } from "@/lib/supabase/server";
import type { FeedingMethod } from "@/lib/profile-rules";

export type Baby = {
  id: string;
  name: string;
  date_of_birth: string; // YYYY-MM-DD
  feeding_method: FeedingMethod | null;
};

export type Household = {
  userId: string;
  email: string | undefined;
  displayName: string | null;
  timezone: string;
  units: "metric" | "imperial";
  baby: Baby | null;
};

/**
 * The signed-in parent, their timezone and their baby (v0.1: at most one).
 * Returns null when signed out. RLS limits both queries to this user's rows.
 */
export async function getHousehold(): Promise<Household | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;

  const [profile, baby] = await Promise.all([
    supabase.from("profiles").select("display_name, timezone, units").eq("id", auth.user.id).maybeSingle(),
    supabase
      .from("babies")
      .select("id, name, date_of_birth, feeding_method")
      .order("created_at")
      .limit(1)
      .maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  if (baby.error) throw baby.error;

  return {
    userId: auth.user.id,
    email: auth.user.email,
    displayName: profile.data?.display_name ?? null,
    timezone: profile.data?.timezone ?? "UTC",
    units: profile.data?.units === "imperial" ? "imperial" : "metric",
    baby: (baby.data as Baby | null) ?? null,
  };
}
