import type { Metadata } from "next";
import { RevenueView } from "@/components/revenue/RevenueView";
import { PageHeader } from "@/components/ui";
import type { PaymentSearch } from "@/lib/server/payments/filters";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Revenue" };
export const instant = false;

export default async function RevenuePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<PaymentSearch> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}`;
  return (
    <>
      <PageHeader eyebrow="Revenue · QRIS via Midtrans · WIB" title="Revenue" description="QRIS payments from your photoboxes, dated by the time the QR code was shown on the booth." />
      <RevenueView organizationId={ctx.tenant.id} tenantBase={base} path={`${base}/revenue`} sp={sp} />
    </>
  );
}
