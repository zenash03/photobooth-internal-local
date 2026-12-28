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
        eyebrow="Sheet 02 · Account"
        title="Waiting for access"
        subtitle="Your account is ready. The MemoriAbadi team adds you to a business; new organizations cannot sign themselves up."
      >
        {viewer.tenants.length > 0 ? (
          <p className="text-sm text-muted">
            Go to{" "}
            {viewer.tenants.map((t, i) => (
              <span key={t.id}>
                {i ? ", " : ""}
                <Link href={`/t/${t.slug}`} className="font-medium text-accent underline underline-offset-4 hover:text-ink">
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
    <AuthShell
      eyebrow="Sheet 02 · New business"
      title="Add a business"
      subtitle="Platform staff only. For the primary MemoriAbadi organization, use the bootstrap/provision CLI instead."
    >
      <CreateTenantForm />
      {viewer.tenants.length > 0 ? (
        <p className="mt-6 border-t border-dashed border-line-strong pt-4 text-sm text-muted">
          Or go back to{" "}
          {viewer.tenants.map((t, i) => (
            <span key={t.id}>
              {i ? ", " : ""}
              <Link href={`/t/${t.slug}`} className="font-medium text-accent underline underline-offset-4 hover:text-ink">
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
