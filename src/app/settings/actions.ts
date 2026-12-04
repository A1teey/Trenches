"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getHousehold } from "@/lib/data/household";
import { todayIn } from "@/lib/dates";
import { MAX_DISPLAY_NAME, validTimezone, validateBaby } from "@/lib/profile-rules";

export type SettingsState = { error?: string; success?: string };

const SAVE_FAILED = "Couldn't save that. Please try again.";

export async function updateBaby(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const household = await getHousehold();
  if (!household) redirect("/login");
  if (!household.baby) redirect("/onboarding");

  const baby = validateBaby(
    {
      name: formData.get("name"),
      date_of_birth: formData.get("date_of_birth"),
      feeding_method: formData.get("feeding_method"),
    },
    todayIn(household.timezone),
  );
  if (typeof baby === "string") return { error: baby };

  const supabase = await createClient();
  const { error } = await supabase.from("babies").update(baby).eq("id", household.baby.id);
  if (error) return { error: SAVE_FAILED };

  refresh();
  return { success: "Saved." };
}

export async function updateProfile(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const household = await getHousehold();
  if (!household) redirect("/login");

  const displayName = String(formData.get("display_name") ?? "").trim();
  if (displayName.length > MAX_DISPLAY_NAME) {
    return { error: `Keep your name under ${MAX_DISPLAY_NAME} characters.` };
  }
  const units = formData.get("units");
  if (units !== "metric" && units !== "imperial") return { error: "Choose metric or imperial." };
  const timezone = validTimezone(formData.get("timezone"));
  if (!timezone) return { error: "Choose a timezone from the list." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName || null, units, timezone })
    .eq("id", household.userId);
  if (error) return { error: SAVE_FAILED };

  refresh();
  return { success: "Saved." };
}

/** Permanently deletes the signed-in user's login, profile, baby and activities. */
export async function deleteAccount(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const household = await getHousehold();
  if (!household) redirect("/login");

  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") {
    return { error: 'Type DELETE to confirm.' };
  }

  const supabase = await createClient();
  // See supabase/migrations/20261205000000_delete_my_account.sql
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: "Couldn't delete your account. Please try again." };

  // The user no longer exists; just clear this browser's session cookies.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?deleted=1");
}
