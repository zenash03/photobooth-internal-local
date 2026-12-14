import type { Metadata } from "next";
import { RegisterForm } from "@/app/register/register-form";
import { AuthShell } from "@/components/auth/AuthShell";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <AuthShell title="Create your account" subtitle="Next, you'll add your photobox business.">
      <RegisterForm />
    </AuthShell>
  );
}
