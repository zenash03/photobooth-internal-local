"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/actions/auth";
import { Button, Field, FormError, inputClass } from "@/components/ui";

export function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerAction, {});

  return (
    <div className="flex flex-col gap-5">
      <FormError message={state.error} />
      <form action={formAction} key={JSON.stringify(state.values ?? {})} className="flex flex-col gap-4">
        <Field label="Your name">
          <input autoComplete="name" className={inputClass} name="name" type="text" defaultValue={state.values?.name} />
        </Field>
        <Field label="Email">
          <input autoComplete="email" className={inputClass} name="email" required type="email" defaultValue={state.values?.email} />
        </Field>
        <Field label="Password" hint="At least 8 characters, including a letter and a number.">
          <input autoComplete="new-password" className={inputClass} minLength={8} name="password" required type="password" />
        </Field>
        <Button disabled={pending} type="submit" className="mt-2 w-full py-2.5">
          {pending ? "Creating account…" : "Create account"}
        </Button>
      </form>
      <p className="text-sm text-muted">
        Already have an account?{" "}
        <Link className="font-medium text-accent underline underline-offset-4 hover:text-ink" href="/login">
          Sign in
        </Link>
      </p>
    </div>
  );
}
