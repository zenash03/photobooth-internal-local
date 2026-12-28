import { Suspense } from "react";
import type { Metadata } from "next";
import { isGoogleAuthConfigured } from "@/auth";
import { LoginForm } from "@/app/login/login-form";
import { AuthShell } from "@/components/auth/AuthShell";
import { safeAuthCallbackUrl } from "@/lib/auth-callback";
import { takeAuthFlash } from "@/lib/auth-flash";

export const metadata: Metadata = { title: "Sign in" };

type PageProps = { searchParams: Promise<{ callbackUrl?: string }> };

export default function LoginPage({ searchParams }: PageProps) {
  return (
    <AuthShell
      eyebrow="Sheet 01 · Sign in"
      title="Sign in"
      subtitle="Licenses, booth status and takings for the photoboxes you run."
    >
      <Suspense>
        <LoginPageForm searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function LoginPageForm({ searchParams }: PageProps) {
  const flash = await takeAuthFlash();
  const params = await searchParams;
  const callbackUrl = safeAuthCallbackUrl(params.callbackUrl);
  return (
    <LoginForm
      googleEnabled={isGoogleAuthConfigured()}
      oauthError={flash}
      callbackUrl={callbackUrl}
    />
  );
}
