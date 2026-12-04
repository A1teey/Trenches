"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";
import { signup, type FormState } from "../actions";
import { Field, FormMessage, Heading, SubmitButton } from "@/components/form-ui";

const noop = () => () => {};
const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const serverTimezone = () => "";

export default function SignupPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(signup, {});
  // Saved to the profile so "today" means the parent's today, not UTC.
  const timezone = useSyncExternalStore(noop, browserTimezone, serverTimezone);

  if (state.success) {
    return (
      <>
        <Heading title="Check your email" />
        <FormMessage success={state.success} />
        <p className="mt-6 text-center text-sm">
          <Link href="/login" className="font-semibold text-indigo-600 dark:text-indigo-400">
            Back to log in
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <Heading title="Create your account" subtitle="Takes less than a minute." />
      <form action={action} className="space-y-4">
        <input type="hidden" name="timezone" value={timezone} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          placeholder="At least 8 characters"
          required
        />
        <FormMessage error={state.error} />
        <SubmitButton pending={pending}>Sign up</SubmitButton>
      </form>
      <p className="mt-6 text-center text-sm opacity-80">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-indigo-600 dark:text-indigo-400">
          Log in
        </Link>
      </p>
    </>
  );
}
