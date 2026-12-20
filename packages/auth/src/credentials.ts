import { getPrisma } from "@memori-abadi/database";
import { verifyPassword } from "@memori-abadi/security";
import { isValidEmail, normalizeEmail } from "./email";
import type { PublicUser } from "./register";

export async function verifyUserCredentials(
  emailInput: unknown,
  passwordInput: unknown,
): Promise<PublicUser | null> {
  const email = normalizeEmail(typeof emailInput === "string" ? emailInput : "");
  const password = typeof passwordInput === "string" ? passwordInput : "";

  if (!isValidEmail(email) || password.length === 0) {
    return null;
  }

  const user = await getPrisma().user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      passwordHash: true,
    },
  });

  if (!user?.passwordHash) {
    return null;
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
  };
}
