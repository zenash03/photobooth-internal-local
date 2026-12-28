"use server";

import { createHash } from "node:crypto";
import { signIn, signOut } from "@/auth";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeAuthCallbackUrl } from "@/lib/auth-callback";
import { enforceRateLimit, rateLimitFormError } from "@/lib/server/rate-limit";

export type AuthFormState = {
  error?: string;
  /** What the user typed (not the password), so the form keeps it after an error. */
  values?: { email?: string; name?: string };
};

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function emailRateKey(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

export async function registerAction(
  prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  void prev;
  void formData;
  return {
    error: "Public registration is disabled. Ask an administrator to provision an account.",
  };
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = formValue(formData, "email");
  const password = formValue(formData, "password");
  const redirectTo = safeAuthCallbackUrl(formValue(formData, "callbackUrl"));

  const hdrs = await headers();
  const ip = (hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() || hdrs.get("x-real-ip") || "unknown").slice(0, 128);
  const limited = await enforceRateLimit({
    bucket: "login",
    key: `${ip}:${emailRateKey(email || "empty")}`,
    required: true,
  });
  if (!limited.ok) {
    return { error: rateLimitFormError(limited.retryAfterSec), values: { email } };
  }

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid email or password.", values: { email } };
    }
    throw error;
  }

  return {};
}

export async function googleSignInAction(formData: FormData): Promise<void> {
  const redirectTo = safeAuthCallbackUrl(formValue(formData, "callbackUrl"));
  await signIn("google", { redirectTo });
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
  redirect("/");
}
