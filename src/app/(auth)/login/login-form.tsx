"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login, type FormState } from "../actions";
import { Field, FormMessage, Heading, SubmitButton } from "@/components/form-ui";
import { ClearSavedPages } from "@/components/offline/clear-saved-pages";

const LINK_ERROR = "That link is invalid or has expired. Please try again.";

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  const error = state.error ?? (params.get("error") === "link" ? LINK_ERROR : undefined);
  const deleted = params.get("deleted") === "1";

  return (
    <>
      <ClearSavedPages accountDeleted={deleted} />
      <Heading title="Welcome back" subtitle="Log in to keep tracking." />
      <form action={action} className="space-y-4">
        <input type="hidden" name="next" value={params.get("next") ?? "/"} />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <FormMessage
          error={error}
          success={deleted && !error ? "Your account and all its data have been deleted." : undefined}
        />
        <SubmitButton pending={pending}>Log in</SubmitButton>
      </form>
      <div className="mt-6 space-y-3 text-center text-sm">
        <Link href="/forgot-password" className="block underline-offset-4 hover:underline">
          Forgot your password?
        </Link>
        <p className="opacity-80">
          New here?{" "}
          <Link href="/signup" className="font-semibold text-indigo-600 dark:text-indigo-400">
            Create an account
          </Link>
        </p>
      </div>
    </>
  );
}
