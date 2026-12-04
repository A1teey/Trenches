"use client";

import { useActionState, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Baby } from "@/lib/data/household";
import { Field, FormMessage, SubmitButton } from "@/components/form-ui";
import { AppTabs } from "@/components/app-tabs";
import { signOut } from "../(auth)/actions";
import {
  deleteAccount,
  updateBaby,
  updateProfile,
  type SettingsState,
} from "./actions";

const FEEDING_OPTIONS = [
  { value: "breast", label: "Breastfeeding" },
  { value: "formula", label: "Formula" },
  { value: "mixed", label: "A mix of both" },
] as const;

const UNIT_OPTIONS = [
  { value: "metric", label: "Metric (ml)" },
  { value: "imperial", label: "Imperial (fl oz)" },
] as const;

const noop = () => () => {};
const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimezone = () => "";

export function SettingsView(p: {
  baby: Baby;
  email: string;
  displayName: string;
  timezone: string;
  units: "metric" | "imperial";
  timezones: string[];
  today: string;
  earliest: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <main className="flex-1 px-5 pt-6 pb-16">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <AppTabs current="settings" />
        <BabySection baby={p.baby} today={p.today} earliest={p.earliest} />
        <ProfileSection
          displayName={p.displayName}
          timezone={p.timezone}
          units={p.units}
          timezones={p.timezones}
        />
        <DataSection />
        <AccountSection email={p.email} />
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-8">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function RadioCards({
  name,
  options,
  defaultValue,
}: {
  name: string;
  options: readonly { value: string; label: string }[];
  defaultValue: string | null;
}) {
  return (
    <div className="space-y-2">
      {options.map((o) => (
        <label
          key={o.value}
          className="flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-black/15 px-4 has-[:checked]:border-indigo-600 has-[:checked]:bg-indigo-50 dark:border-white/20 dark:has-[:checked]:bg-indigo-950"
        >
          <input
            type="radio"
            name={name}
            value={o.value}
            defaultChecked={o.value === defaultValue}
            className="size-5 accent-indigo-600"
          />
          <span className="text-base">{o.label}</span>
        </label>
      ))}
    </div>
  );
}

function BabySection({ baby, today, earliest }: { baby: Baby; today: string; earliest: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateBaby, {});
  return (
    <Section title="Baby">
      <form action={action} className="space-y-4">
        <Field label="Name" name="name" defaultValue={baby.name} maxLength={50} autoComplete="off" required />
        <Field
          label="Date of birth"
          name="date_of_birth"
          type="date"
          defaultValue={baby.date_of_birth}
          min={earliest}
          max={today}
          required
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Feeding</legend>
          <RadioCards name="feeding_method" options={FEEDING_OPTIONS} defaultValue={baby.feeding_method} />
        </fieldset>
        <FormMessage error={state.error} success={state.success} />
        <SubmitButton pending={pending}>Save baby details</SubmitButton>
      </form>
    </Section>
  );
}

function ProfileSection(p: {
  displayName: string;
  timezone: string;
  units: "metric" | "imperial";
  timezones: string[];
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(updateProfile, {});
  const [timezone, setTimezone] = useState(p.timezone);
  const device = useSyncExternalStore(noop, deviceTimezone, serverTimezone);

  return (
    <Section title="You">
      <form action={action} className="space-y-4">
        <Field
          label="Your name (optional)"
          name="display_name"
          defaultValue={p.displayName}
          maxLength={50}
          autoComplete="given-name"
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Units</legend>
          <RadioCards name="units" options={UNIT_OPTIONS} defaultValue={p.units} />
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Timezone</span>
          <select
            name="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="h-12 w-full rounded-xl border border-black/15 bg-transparent px-3 text-base outline-none focus:ring-2 focus:ring-indigo-500 dark:border-white/20"
          >
            {p.timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <span className="mt-1.5 block text-sm opacity-60">
            Decides when &ldquo;today&rdquo; starts and the times you see.
          </span>
        </label>
        {device && device !== timezone && p.timezones.includes(device) && (
          <button
            type="button"
            onClick={() => setTimezone(device)}
            className="text-sm font-medium text-indigo-600 dark:text-indigo-400"
          >
            Use this device&apos;s timezone ({device.replaceAll("_", " ")})
          </button>
        )}
        <FormMessage error={state.error} success={state.success} />
        <SubmitButton pending={pending}>Save</SubmitButton>
      </form>
    </Section>
  );
}

function DataSection() {
  const link =
    "flex h-12 flex-1 items-center justify-center rounded-xl border border-black/15 font-semibold dark:border-white/20";
  return (
    <Section title="Your data">
      <p className="mb-3 text-sm opacity-70">
        Download everything you&apos;ve logged. JSON includes your profile and baby details; CSV
        opens in a spreadsheet.
      </p>
      <div className="flex gap-2">
        <a href="/api/export?format=csv" download className={link}>
          Download CSV
        </a>
        <a href="/api/export?format=json" download className={link}>
          Download JSON
        </a>
      </div>
    </Section>
  );
}

function AccountSection({ email }: { email: string }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(deleteAccount, {});
  const [showDelete, setShowDelete] = useState(false);

  return (
    <Section title="Account">
      <p className="mb-3 text-sm opacity-70">Signed in as {email}</p>
      <form action={signOut}>
        <button
          type="submit"
          className="h-12 w-full rounded-xl border border-black/15 font-semibold dark:border-white/20"
        >
          Log out
        </button>
      </form>

      <div className="mt-8 rounded-2xl border border-red-300 p-4 dark:border-red-900">
        <h3 className="font-semibold text-red-700 dark:text-red-400">Delete account</h3>
        <p className="mt-1 text-sm opacity-80">
          Permanently deletes your account, your baby&apos;s profile and everything you&apos;ve
          logged. This can&apos;t be undone — download your data first if you want a copy.
        </p>
        {showDelete ? (
          <form action={action} className="mt-4 space-y-3">
            <Field
              label="Type DELETE to confirm"
              name="confirm"
              autoComplete="off"
              autoCapitalize="characters"
              required
            />
            <FormMessage error={state.error} />
            <button
              type="submit"
              disabled={pending}
              className="h-12 w-full rounded-xl bg-red-600 font-semibold text-white disabled:opacity-60"
            >
              {pending ? "Deleting…" : "Delete my account and data"}
            </button>
            <button
              type="button"
              onClick={() => setShowDelete(false)}
              className="h-10 w-full text-sm opacity-70"
            >
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="mt-4 h-12 w-full rounded-xl border border-red-300 font-semibold text-red-700 dark:border-red-900 dark:text-red-400"
          >
            Delete account…
          </button>
        )}
      </div>
    </Section>
  );
}
