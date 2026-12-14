import { auth } from "@/auth";
import { redirect } from "next/navigation";

export async function getCurrentSession() {
  return auth();
}

export async function requireUser() {
  const session = await getCurrentSession();
  const userId = session?.user?.id;
  if (!userId) {
    redirect("/login");
  }

  return {
    user: {
      id: userId,
      email: session.user.email,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
    },
  };
}
