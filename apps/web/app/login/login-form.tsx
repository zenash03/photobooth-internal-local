"use client";

import { googleSignInAction, loginAction } from "@/app/actions/auth";
import { useActionState } from "react";

export function LoginForm({
  googleEnabled,
  oauthError,
}: {
  googleEnabled: boolean;
  oauthError?: string | undefined;
}) {
  const [state, formAction, pending] = useActionState(loginAction, {});

  return (
    <div className="flex flex-col gap-6">
      {(state.error || oauthError) && (
        <p className="text-sm text-red-600" role="alert">
          {state.error ?? oauthError}
        </p>
      )}
      <form action={formAction} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
          Email
          <input
            autoComplete="email"
            className="rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
            name="email"
            required
            type="email"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-700 dark:text-zinc-300">
          Password
          <input
            autoComplete="current-password"
            className="rounded-lg border border-zinc-200 px-3 py-2 text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
            name="password"
            required
            type="password"
          />
        </label>
        <button
          className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-50 dark:text-zinc-950"
          disabled={pending}
          type="submit"
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      {googleEnabled ? (
        <form action={googleSignInAction}>
          <button
            className="w-full rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-950 dark:border-zinc-800 dark:text-zinc-50"
            type="submit"
          >
            Continue with Google
          </button>
        </form>
      ) : null}
      <p className="text-sm text-zinc-500">
        No account?{" "}
        <a className="underline" href="/register">
          Create one
        </a>
      </p>
    </div>
  );
}
