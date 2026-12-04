"use client";

import { useActionState } from "react";
import { updatePassword, type FormState } from "../actions";
import { Field, FormMessage, Heading, SubmitButton } from "@/components/form-ui";

// Reached from the password-reset email via /auth/confirm, which signs the
// user in first. proxy.ts sends signed-out visitors to /login.
export default function ResetPasswordPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePassword, {});

  return (
    <>
      <Heading title="Choose a new password" />
      <form action={action} className="space-y-4">
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          placeholder="At least 8 characters"
          required
        />
        <Field
          label="Confirm new password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />
        <FormMessage error={state.error} />
        <SubmitButton pending={pending}>Save password</SubmitButton>
      </form>
    </>
  );
}
