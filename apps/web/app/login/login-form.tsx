"use client";

import { useActionState, useEffect, useState } from "react";
import { googleSignInAction, loginAction } from "@/app/actions/auth";
import { AUTH_FLASH_COOKIE } from "@/lib/auth-flash-cookie";
import { Button, Field, FormError, inputClass } from "@/components/ui";

export function LoginForm({
  googleEnabled,
  oauthError,
  callbackUrl = "/dashboard",
}: {
  googleEnabled: boolean;
  oauthError?: string | undefined;
  callbackUrl?: string;
}) {
  const [state, formAction, pending] = useActionState(loginAction, {});
  const [flash] = useState(oauthError);

  useEffect(() => {
    if (!oauthError) {
      return;
    }
    document.cookie = `${AUTH_FLASH_COOKIE}=; path=/; max-age=0`;
  }, [oauthError]);

  return (
    <div className="flex flex-col gap-5">
      <FormError message={state.error ?? flash} />
      <form action={formAction} key={state.values?.email ?? ""} className="flex flex-col gap-4">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <Field label="Email">
          <input autoComplete="email" className={inputClass} name="email" required type="email" defaultValue={state.values?.email} />
        </Field>
        <Field label="Password">
          <input autoComplete="current-password" className={inputClass} name="password" required type="password" />
        </Field>
        <Button disabled={pending} type="submit" className="mt-2 w-full py-2.5">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      {googleEnabled ? (
        <>
          <div className="label flex items-center gap-3">
            <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
          </div>
          <form action={googleSignInAction}>
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <Button variant="secondary" type="submit" className="w-full py-2.5">
              Continue with Google
            </Button>
          </form>
        </>
      ) : null}
      <p className="border-t border-dashed border-line-strong pt-4 text-xs leading-relaxed text-muted">
        No account yet? Accounts are set up by an administrator, or through an invitation link from your team.
      </p>
    </div>
  );
}
