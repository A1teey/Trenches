"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type FormState } from "../actions";
import { Field, FormMessage, Heading, SubmitButton } from "@/components/form-ui";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    requestPasswordReset,
    {},
  );

  return (
    <>
      <Heading
        title="Reset your password"
        subtitle="We'll email you a link to choose a new one."
      />
      {state.success ? (
        <FormMessage success={state.success} />
      ) : (
        <form action={action} className="space-y-4">
          <Field label="Email" name="email" type="email" autoComplete="email" required />
          <FormMessage error={state.error} />
          <SubmitButton pending={pending}>Send reset link</SubmitButton>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-semibold text-indigo-600 dark:text-indigo-400">
          Back to log in
        </Link>
      </p>
    </>
  );
}
