import { argon2id, hash, verify } from "argon2";

const ARGON2_OPTIONS = {
  type: argon2id,
} as const;

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

export function isArgon2idHash(value: string): boolean {
  return value.startsWith("$argon2id$");
}
