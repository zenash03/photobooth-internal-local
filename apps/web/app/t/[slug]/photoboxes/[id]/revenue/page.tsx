import type { Metadata } from "next";
import { RevenueView } from "@/components/revenue/RevenueView";
import type { PaymentSearch } from "@/lib/server/payments/filters";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Photobox revenue" };
export const instant = false;

export default async function PhotoboxRevenue({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<PaymentSearch> }) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const base = `/t/${slug}`;
  return <RevenueView organizationId={ctx.tenant.id} tenantBase={base} path={`${base}/photoboxes/${box.id}/revenue`} photoboxId={box.id} sp={sp} />;
}
