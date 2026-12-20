import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PUBLIC_ORGANIZATION_CREATION_ENABLED } from "@memori-abadi/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { CreateTenantForm } from "@/features/tenants/CreateTenantForm";
import { requireViewer } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Your account" };

export default function OnboardingPage() {
  return (
    <Suspense>
      <Onboarding />
    </Suspense>
  );
}

async function Onboarding() {
  const viewer = await requireViewer();
  const canCreate = PUBLIC_ORGANIZATION_CREATION_ENABLED || viewer.isPlatformAdmin;

  if (!canCreate) {
    return (
      <AuthShell
        title="Waiting for access"
        subtitle="Your account is ready. The MemoriAbadi team will add you to a business — there is no self-serve signup for new organizations."
      >
        {viewer.tenants.length > 0 ? (
          <p className="text-sm text-muted">
            Go to{" "}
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
        ) : (
          <p className="text-sm text-muted">If you expected access already, contact MemoriAbadi support.</p>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Add a business" subtitle="Platform staff only. Prefer the bootstrap/provision CLI for the primary MemoriAbadi organization.">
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
    </AuthShell>
  );
}
