import type { PublicUser } from "./users";

export type { PublicUser } from "./users";

export type RegisterInput = {
  email: unknown;
  password: unknown;
  name?: unknown;
};

export type RegisterResult =
  | { ok: true; user: PublicUser }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_password"
        | "email_taken"
        | "registration_disabled";
      passwordError?: string;
    };

export async function registerUser(
  _input: RegisterInput,
): Promise<RegisterResult> {
  return { ok: false, error: "registration_disabled" };
}
