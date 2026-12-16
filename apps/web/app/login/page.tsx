import { Suspense } from "react";
import type { Metadata } from "next";
import { isGoogleAuthConfigured } from "@/auth";
import { LoginForm } from "@/app/login/login-form";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to see your photoboxes.">
      <Suspense>
        <LoginPageForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function LoginPageForm({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const oauthError =
    params.error === "OAuthAccountNotLinked"
      ? "This email is already registered with a different sign-in method."
      : params.error === "AccessDenied"
        ? "This Google account is not provisioned."
        : params.error
          ? "Sign-in could not be completed."
          : undefined;

  return <LoginForm googleEnabled={isGoogleAuthConfigured()} oauthError={oauthError} />;
}
