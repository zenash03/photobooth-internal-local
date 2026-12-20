import { getPrisma } from "@memori-abadi/database";
import { hashPassword } from "@memori-abadi/security";
import { isValidEmail, normalizeEmail } from "./email";
import { validatePasswordPolicy } from "./password-policy";
export type PublicUser = {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
};

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toPublicUser(user: {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

export type CreateCredentialsUserResult =
  | { ok: true; user: PublicUser; created: boolean }
  | {
      ok: false;
      error: "invalid_email" | "invalid_password" | "email_taken";
      passwordError?: string;
    };

export async function createCredentialsUser(input: {
  email: unknown;
  password: unknown;
  name?: unknown;
}): Promise<CreateCredentialsUserResult> {
  const email = normalizeEmail(readString(input.email));
  const password = readString(input.password);
  const nameValue = readString(input.name).trim();
  const name = nameValue.length > 0 ? nameValue.slice(0, 100) : null;

  if (!isValidEmail(email)) {
    return { ok: false, error: "invalid_email" };
  }

  const existing = await getPrisma().user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
    },
  });

  if (existing) {
    return { ok: true, user: toPublicUser(existing), created: false };
  }

  const passwordError = validatePasswordPolicy(password);
  if (passwordError) {
    return { ok: false, error: "invalid_password", passwordError };
  }

  const passwordHash = await hashPassword(password);

  try {
    const user = await getPrisma().user.create({
      data: {
        email,
        name,
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
      },
    });

    return { ok: true, user: toPublicUser(user), created: true };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { ok: false, error: "email_taken" };
    }
    throw error;
  }
}

export async function findUserByEmail(email: string) {
  return getPrisma().user.findUnique({
    where: { email: normalizeEmail(email) },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      passwordHash: true,
    },
  });
}
