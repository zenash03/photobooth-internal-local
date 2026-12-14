import { Suspense } from "react";
import { redirect } from "next/navigation";
import { homePath, requireViewer } from "@/lib/server/tenant";

/** After sign-in: go to the first business, the platform admin area, or onboarding. */
export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-sm text-muted">Loading…</p>}>
      <Redirect />
    </Suspense>
  );
}

async function Redirect(): Promise<null> {
  redirect(homePath(await requireViewer()));
}
