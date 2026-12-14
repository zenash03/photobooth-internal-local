import Link from "next/link";
import { getDb } from "@snap2snap/database";
import { LicenseStatusBadge, OnlineBadge } from "@/components/status";
import { Badge, Card, EmptyState, PageHeader, Table, Td, formatDateTime } from "@/components/ui";
import { orgScope, requireUser } from "@/lib/server/auth";
import { asHealth } from "@/lib/server/device-status";
import { currentIssues } from "@/lib/server/monitoring/rules";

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
    // Booths whose license was moved to another PC stay in history but are hidden here.
    where: { ...orgScope(user), licenseId: { not: null } },
    include: { license: true, organization: { select: { name: true } } },
    orderBy: [{ lastSeenAt: { sort: "desc", nulls: "last" } }],
  });

  return (
    <>
      <PageHeader title="Booths" description="Booth PCs with an active binding. This page refreshes every 30 seconds; a booth is offline after 3 minutes without a check-in." />
      <Card>
        {devices.length === 0 ? (
          <EmptyState>No booth has activated a license yet.</EmptyState>
        ) : (
          <Table
            head={["Booth", ...(isAdmin ? ["Owner"] : []), "Connection", "Camera", "Printer", "Issues", "License", "App", "Last seen"]}
          >
            {devices.map((d) => {
              const health = asHealth(d.lastHealth);
              return (
                <tr key={d.id}>
                  <Td>
                    <Link href={`/booths/${d.id}`} className="font-medium text-zinc-900 hover:underline">
                      {d.name}
                    </Link>
                  </Td>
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
                    <div className="flex flex-wrap gap-1">
                      {currentIssues(health).map((i) => (
                        <Badge key={i.label} tone={i.severity === "CRITICAL" ? "red" : "amber"}>
                          {i.severity === "CRITICAL" ? "✕" : "▲"} {i.label}
                        </Badge>
                      ))}
                    </div>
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
