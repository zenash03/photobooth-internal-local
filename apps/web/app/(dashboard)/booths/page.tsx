import Link from "next/link";
import { getDb } from "@snap2snap/database";
import { LicenseStatusBadge, OnlineBadge } from "@/components/status";
import { Badge, Card, EmptyState, PageHeader, Table, Td, formatDateTime } from "@/components/ui";
import { orgScope, requireUser } from "@/lib/server/auth";
import { asHealth } from "@/lib/server/device-status";

function HardwareBadge({ state }: { state: string | undefined }) {
  if (!state) return <span className="text-zinc-400">—</span>;
  if (state === "connected") return <Badge tone="green">OK</Badge>;
  if (state === "error") return <Badge tone="red">Error</Badge>;
  if (state === "disconnected") return <Badge tone="amber">Disconnected</Badge>;
  return <Badge>{state}</Badge>;
}

export default async function BoothsPage() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const devices = await getDb().device.findMany({
    where: orgScope(user),
    include: { license: true, organization: { select: { name: true } } },
    orderBy: [{ lastSeenAt: { sort: "desc", nulls: "last" } }],
  });

  return (
    <>
      <PageHeader title="Booths" description="Booth PCs that have activated a license. Status updates every minute." />
      <Card>
        {devices.length === 0 ? (
          <EmptyState>No booth has activated a license yet.</EmptyState>
        ) : (
          <Table
            head={["Booth", ...(isAdmin ? ["Owner"] : []), "Connection", "Camera", "Printer", "License", "App", "Last seen"]}
          >
            {devices.map((d) => {
              const health = asHealth(d.lastHealth);
              return (
                <tr key={d.id}>
                  <Td className="font-medium text-zinc-900">{d.name}</Td>
                  {isAdmin ? <Td>{d.organization.name}</Td> : null}
                  <Td>
                    <OnlineBadge lastSeenAt={d.lastSeenAt} />
                  </Td>
                  <Td>
                    <HardwareBadge state={health?.camera?.state} />
                  </Td>
                  <Td>
                    <HardwareBadge state={health?.printer?.state} />
                    {health?.printer?.mediaRemaining != null ? (
                      <span className="ml-2 text-xs text-zinc-500">{health.printer.mediaRemaining} prints left</span>
                    ) : null}
                  </Td>
                  <Td>
                    {d.license ? (
                      <Link href={`/licenses/${d.license.id}`} className="inline-flex items-center gap-2 hover:underline">
                        <LicenseStatusBadge license={d.license} />
                      </Link>
                    ) : (
                      <Badge>Unbound</Badge>
                    )}
                  </Td>
                  <Td className="font-mono text-xs">{d.appVersion ?? "—"}</Td>
                  <Td className="whitespace-nowrap">{formatDateTime(d.lastSeenAt)}</Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </>
  );
}
