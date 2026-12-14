import { getPrisma } from "@snap2snap/database";
import { hashPassword } from "@snap2snap/security";
import { isValidEmail, normalizeEmail } from "./email";
import { validatePasswordPolicy } from "./password-policy";

export type PublicUser = {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
};

export type RegisterInput = {
  email: unknown;
  password: unknown;
  name?: unknown;
};

export type RegisterResult =
  | { ok: true; user: PublicUser }
  | {
      ok: false;
      error: "invalid_email" | "invalid_password" | "email_taken";
      passwordError?: string;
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

export async function registerUser(input: RegisterInput): Promise<RegisterResult> {
  const email = normalizeEmail(readString(input.email));
  const password = readString(input.password);
  const nameValue = readString(input.name).trim();
  const name = nameValue.length > 0 ? nameValue.slice(0, 100) : null;

  if (!isValidEmail(email)) {
    return { ok: false, error: "invalid_email" };
  }

  const passwordError = validatePasswordPolicy(password);
  if (passwordError) {
    return { ok: false, error: "invalid_password", passwordError };
  }

  const passwordHash = await hashPassword(password);
  const prisma = getPrisma();

  try {
    const user = await prisma.user.create({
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

    return { ok: true, user: toPublicUser(user) };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { ok: false, error: "email_taken" };
    }
    throw error;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}
