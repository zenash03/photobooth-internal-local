"use client";

import Link from "next/link";
import { useActionState } from "react";
import { googleSignInAction, loginAction } from "@/app/actions/auth";
import { Button, Field, FormError, inputClass } from "@/components/ui";

export function LoginForm({ googleEnabled, oauthError }: { googleEnabled: boolean; oauthError?: string | undefined }) {
  const [state, formAction, pending] = useActionState(loginAction, {});

  return (
    <div className="flex flex-col gap-5">
      <FormError message={state.error ?? oauthError} />
      <form action={formAction} key={state.values?.email ?? ""} className="flex flex-col gap-4">
        <Field label="Email">
          <input autoComplete="email" className={inputClass} name="email" required type="email" defaultValue={state.values?.email} />
        </Field>
        <Field label="Password">
          <input autoComplete="current-password" className={inputClass} name="password" required type="password" />
        </Field>
        <Button disabled={pending} type="submit" className="mt-1 py-2.5">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      {googleEnabled ? (
        <>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
          <form action={googleSignInAction}>
            <Button variant="secondary" type="submit" className="w-full py-2.5">
              Continue with Google
            </Button>
          </form>
        </>
      ) : null}
      <p className="text-sm text-muted">
        New here?{" "}
        <Link className="font-semibold text-brand-600 hover:underline" href="/register">
          Create an account
        </Link>
      </p>
    </div>
  );
}
