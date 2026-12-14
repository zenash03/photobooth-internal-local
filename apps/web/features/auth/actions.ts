"use server";

import { redirect } from "next/navigation";
import { getDb } from "@snap2snap/database";
import { verifyPassword } from "@snap2snap/security";
import { createSession, destroySession } from "@/lib/server/auth";

export type LoginState = { error: string | null; email: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  const user = await getDb().user.findUnique({ where: { email } });
  // Same message whether the email or the password is wrong.
  if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Wrong email or password.", email };
  }
  await createSession(user.id);
  redirect("/dashboard");
}

export async function logout(): Promise<void> {
  await destroySession();
  redirect("/login");
}
