import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@snap2snap/database";
import { LicenseStatusBadge, LicenseTerm, OnlineBadge } from "@/components/status";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Table, Td, formatDateTime } from "@/components/ui";
import { requireAdmin } from "@/lib/server/auth";
import { PaymentSettingsForm } from "@/features/payments/PaymentSettingsForm";

export default async function OwnerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdmin();
  const org = await getDb().organization.findUnique({
    where: { id },
    include: {
      users: { orderBy: { createdAt: "asc" } },
      licenses: { include: { device: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!org) notFound();

  return (
    <>
      <PageHeader
        title={org.name}
        description={[org.contactEmail, org.contactPhone].filter(Boolean).join(" · ")}
        actions={
          <Link href="/owners" className="text-sm text-zinc-500 hover:text-zinc-900">
            ← All owners
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardTitle>Accounts</CardTitle>
          <ul className="space-y-3 text-sm">
            {org.users.map((u) => (
              <li key={u.id}>
                <p className="font-medium text-zinc-900">
                  {u.name} {u.isActive ? null : <Badge tone="red">Disabled</Badge>}
                </p>
                <p className="text-xs text-zinc-500">{u.email}</p>
                <p className="text-xs text-zinc-500">Last sign-in: {formatDateTime(u.lastLoginAt)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-6 border-t border-zinc-100 pt-5">
            <h3 className="mb-3 text-sm font-semibold text-zinc-900">
              Midtrans {org.paymentMode === "OWN" ? <Badge>Own account</Badge> : <Badge tone="blue">Central</Badge>}
            </h3>
            <PaymentSettingsForm
              org={{ id: org.id, paymentMode: org.paymentMode, midtransEnvironment: org.midtransEnvironment, midtransServerKeyHint: org.midtransServerKeyHint }}
              canChangeMode
            />
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardTitle>Licenses and booths</CardTitle>
          {org.licenses.length === 0 ? (
            <EmptyState>
              No licenses yet. <Link href="/licenses" className="underline">Generate one</Link>.
            </EmptyState>
          ) : (
            <Table head={["License", "Duration", "Status", "Booth PC", "Connection"]}>
              {org.licenses.map((l) => (
                <tr key={l.id}>
                  <Td>
                    <Link href={`/licenses/${l.id}`} className="font-medium text-zinc-900 hover:underline">
                      {l.label}
                    </Link>
                  </Td>
                  <Td>
                    <LicenseTerm license={l} />
                  </Td>
                  <Td>
                    <LicenseStatusBadge license={l} />
                  </Td>
                  <Td>{l.device?.name ?? <span className="text-zinc-400">Not activated</span>}</Td>
                  <Td>{l.device ? <OnlineBadge lastSeenAt={l.device.lastSeenAt} /> : "—"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
