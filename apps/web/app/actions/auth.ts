"use server";

import { registerUser } from "@snap2snap/auth";
import { signIn, signOut } from "@/auth";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";

export type AuthFormState = {
  error?: string;
};

function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function registerAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = formValue(formData, "email");
  const password = formValue(formData, "password");
  const name = formValue(formData, "name");

  const result = await registerUser({ email, password, name });
  if (!result.ok) {
    if (result.error === "invalid_email") {
      return { error: "Enter a valid email address." };
    }
    if (result.error === "invalid_password") {
      return {
        error:
          "Password must be 8–128 characters and include a letter and a number.",
      };
    }
    return { error: "An account with this email already exists." };
  }

  try {
    await signIn("credentials", {
      email: result.user.email,
      password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    throw error;
  }

  return {};
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = formValue(formData, "email");
  const password = formValue(formData, "password");

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Invalid email or password." };
    }
    throw error;
  }

  return {};
}

export async function googleSignInAction(): Promise<void> {
  await signIn("google", { redirectTo: "/dashboard" });
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/" });
  redirect("/");
}
