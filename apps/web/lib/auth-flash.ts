import { cookies } from "next/headers";
import { AUTH_FLASH_COOKIE } from "@/lib/auth-flash-cookie";

export { AUTH_FLASH_COOKIE };

export function messageForAuthError(code: string | undefined): string | undefined {
  if (!code) {
    return undefined;
  }
  if (code === "OAuthAccountNotLinked") {
    return "This email is already registered with a different sign-in method.";
  }
  if (code === "AccessDenied") {
    return "This Google account is not provisioned.";
  }
  if (code === "Configuration") {
    return "Sign-in is not configured. Set AUTH_SECRET in .env and restart the app.";
  }
  if (code === "AdapterError" || code === "Callback") {
    return "Sign-in could not reach the database. Apply pending migrations and try again.";
  }
  return "Sign-in could not be completed.";
}

export async function takeAuthFlash(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(AUTH_FLASH_COOKIE)?.value;
}
