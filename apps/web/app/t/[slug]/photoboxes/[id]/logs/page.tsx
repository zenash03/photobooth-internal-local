import type { Metadata } from "next";
import { LogsView, type LogSearch } from "@/components/logs/LogsView";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Photobox logs" };
export const instant = false;

export default async function PhotoboxLogs({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<LogSearch> }) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const base = `/t/${slug}`;
  return <LogsView organizationId={ctx.tenant.id} tenantBase={base} path={`${base}/photoboxes/${box.id}/logs`} photoboxId={box.id} sp={sp} />;
}
