import { isGoogleAuthConfigured } from "@/auth";
import { LoginForm } from "@/app/login/login-form";
import { Suspense } from "react";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-md flex-col gap-6 rounded-2xl bg-white p-10 shadow-sm dark:bg-zinc-950">
        <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
          MemoriAbadi Cloud
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Sign in
        </h1>
        <Suspense>
          <LoginPageForm searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function LoginPageForm({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const oauthError =
    params.error === "OAuthAccountNotLinked"
      ? "This email is already registered with a different sign-in method."
      : params.error === "AccessDenied"
        ? "This Google account is not provisioned."
        : params.error
          ? "Sign-in could not be completed."
          : undefined;

  return (
    <LoginForm
      googleEnabled={isGoogleAuthConfigured()}
      oauthError={oauthError}
    />
  );
}
