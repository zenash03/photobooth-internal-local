import { Suspense } from "react";
import type { Metadata } from "next";
import { isGoogleAuthConfigured } from "@/auth";
import { LoginForm } from "@/app/login/login-form";
import { AuthShell } from "@/components/auth/AuthShell";
import { takeAuthFlash } from "@/lib/auth-flash";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to see your photoboxes.">
      <Suspense>
        <LoginPageForm />
      </Suspense>
    </AuthShell>
  );
}

async function LoginPageForm() {
  const flash = await takeAuthFlash();
  return (
    <LoginForm googleEnabled={isGoogleAuthConfigured()} oauthError={flash} />
  );
}
