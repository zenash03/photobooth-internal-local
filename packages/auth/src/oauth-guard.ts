import { normalizeEmail } from "./email";
import { findUserByEmail } from "./users";

export async function allowOAuthSignIn(profile: {
  email?: string | null;
}): Promise<boolean> {
  const email =
    typeof profile.email === "string" ? normalizeEmail(profile.email) : "";
  if (!email) {
    return false;
  }

  const existing = await findUserByEmail(email);
  return existing !== null;
}

export function disableAdapterUserCreation<T>(adapter: T): T {
  return {
    ...(adapter as object),
    createUser: async () => {
      throw new Error("OAuth user creation is disabled");
    },
  } as T;
}
