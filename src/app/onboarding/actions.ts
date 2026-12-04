"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getHousehold } from "@/lib/data/household";
import { todayIn } from "@/lib/dates";
import { validateBaby } from "@/lib/profile-rules";

export type OnboardingState = { error?: string };

export async function createBaby(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const household = await getHousehold();
  if (!household) redirect("/login");
  if (household.baby) redirect("/");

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
  const { error } = await supabase.from("babies").insert(baby);

  // 23505 = unique violation: a baby already exists (e.g. double submit).
  if (error && error.code !== "23505") {
    return { error: "Couldn't save that. Please try again." };
  }

  redirect("/");
}
