import type { Metadata } from "next";
import { LoginForm } from "@/features/auth/LoginForm";

export const metadata: Metadata = { title: "Sign in · Snap2Snap Cloud" };

export default function LoginPage() {
  return (
    <div className="flex flex-1 items-center justify-center bg-zinc-50 px-6 py-16">
      <div className="w-full max-w-sm">
        <p className="text-xs font-semibold tracking-widest text-zinc-500 uppercase">Snap2Snap Cloud</p>
        <h1 className="mt-2 mb-8 text-2xl font-semibold tracking-tight text-zinc-950">Sign in to your dashboard</h1>
        <div className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
