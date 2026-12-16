import { logoutAction } from "@/app/actions/auth";
import { getResolvedOrganization } from "@/lib/session";
import { getPrisma } from "@snap2snap/database";
import { connection } from "next/server";

export async function DashboardScreen() {
  await connection();
  const resolved = await getResolvedOrganization();

  if (!resolved.ok) {
    const message =
      resolved.error === "ambiguous_membership"
        ? "This account is linked to more than one organization. Contact an administrator."
        : "This account is not provisioned for MemoriAbadi Cloud.";

    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
        <main className="flex w-full max-w-lg flex-col gap-4 rounded-2xl bg-white p-10 shadow-sm dark:bg-zinc-950">
          <h1 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">
            Access denied
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{message}</p>
          <form action={logoutAction}>
            <button
              className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
              type="submit"
            >
              Sign out
            </button>
          </form>
        </main>
      </div>
    );
  }

  const { user: sessionUser, organization, membership } = resolved;
  const user = await getPrisma().user.findUnique({
    where: { id: sessionUser.id },
    select: {
      id: true,
      email: true,
      name: true,
      emailVerified: true,
    },
  });

  if (!user) {
    return (
      <div className="flex flex-1 items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
        <p className="text-sm text-zinc-500">Account not found.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center bg-zinc-50 px-6 py-16 font-sans dark:bg-black">
      <main className="flex w-full max-w-2xl flex-col gap-8">
        <section className="flex flex-col gap-6 rounded-2xl bg-white p-10 shadow-sm dark:bg-zinc-950">
          <p className="text-sm font-medium tracking-wide text-zinc-500 uppercase">
            MemoriAbadi Cloud
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {user.name ? `Welcome, ${user.name}` : "Welcome"}
          </h1>
          <dl className="flex flex-col gap-3 text-sm text-zinc-600 dark:text-zinc-400">
            <div>
              <dt className="font-medium text-zinc-950 dark:text-zinc-50">
                Organization
              </dt>
              <dd>
                {organization.name} · {membership.role}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-zinc-950 dark:text-zinc-50">
                Email
              </dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt className="font-medium text-zinc-950 dark:text-zinc-50">
                Email verified
              </dt>
              <dd>{user.emailVerified ? "Yes" : "Not verified"}</dd>
            </div>
          </dl>
          <form action={logoutAction}>
            <button
              className="rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
              type="submit"
            >
              Sign out
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
