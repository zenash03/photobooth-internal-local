import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/AuthShell";
import { CreateTenantForm } from "@/features/tenants/CreateTenantForm";
import { requireViewer } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Add your business" };

export default function OnboardingPage() {
  return (
    <AuthShell title="Add your business" subtitle="One business can run many photoboxes. You can invite your team later.">
      <Suspense>
        <Onboarding />
      </Suspense>
    </AuthShell>
  );
}

async function Onboarding() {
  const viewer = await requireViewer();
  return (
    <>
      <CreateTenantForm />
      {viewer.tenants.length > 0 ? (
        <p className="mt-6 text-sm text-muted">
          Or go back to{" "}
          {viewer.tenants.map((t, i) => (
            <span key={t.id}>
              {i ? ", " : ""}
              <Link href={`/t/${t.slug}`} className="font-semibold text-brand-600 hover:underline">
                {t.name}
              </Link>
            </span>
          ))}
          .
        </p>
      ) : null}
    </>
  );
}
