import type { Metadata } from "next";
import { LogsView, type LogSearch } from "@/components/logs/LogsView";
import { PageHeader } from "@/components/ui";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Logs" };
export const instant = false;

export default async function LogsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<LogSearch> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}`;
  return (
    <>
      <PageHeader
        eyebrow="Logs · times in WIB"
        title="Logs"
        description="Log lines and events sent by your photoboxes. Log lines are kept 14 days; session, capture and print events 400 days, for reports."
      />
      <LogsView organizationId={ctx.tenant.id} tenantBase={base} path={`${base}/logs`} sp={sp} />
    </>
  );
}
