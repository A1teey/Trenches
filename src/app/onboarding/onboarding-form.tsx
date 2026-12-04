"use client";

import { useActionState } from "react";
import { createBaby, type OnboardingState } from "./actions";
import { Field, FormMessage, Heading, SubmitButton } from "@/components/form-ui";

const FEEDING_OPTIONS = [
  { value: "breast", label: "Breastfeeding" },
  { value: "formula", label: "Formula" },
  { value: "mixed", label: "A mix of both" },
] as const;

export function OnboardingForm({ today, earliest }: { today: string; earliest: string }) {
  const [state, action, pending] = useActionState<OnboardingState, FormData>(createBaby, {});

  return (
    <>
      <Heading title="Tell us about your baby" subtitle="Just the basics — you can change these later." />
      <form action={action} className="space-y-5">
        <Field
          label="Baby's name"
          name="name"
          autoComplete="off"
          autoCapitalize="words"
          maxLength={50}
          required
        />
        <Field
          label="Date of birth"
          name="date_of_birth"
          type="date"
          min={earliest}
          max={today}
          required
        />

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">
            How are you feeding? <span className="font-normal opacity-60">(optional)</span>
          </legend>
          <div className="space-y-2">
            {FEEDING_OPTIONS.map((o) => (
              <label
                key={o.value}
                className="flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-black/15 px-4 has-[:checked]:border-indigo-600 has-[:checked]:bg-indigo-50 dark:border-white/20 dark:has-[:checked]:bg-indigo-950"
              >
                <input
                  type="radio"
                  name="feeding_method"
                  value={o.value}
                  className="size-5 accent-indigo-600"
                />
                <span className="text-base">{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <FormMessage error={state.error} />
        <SubmitButton pending={pending}>Continue</SubmitButton>
      </form>
    </>
  );
}
