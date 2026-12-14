import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@snap2snap/database";
import { LicenseStatusBadge, LicenseTerm, OnlineBadge } from "@/components/status";
import { Card, CardTitle, PageHeader, Table, Td, formatDate, formatDateTime } from "@/components/ui";
import { ExpiryForm, ResetBindingForm, ToggleLicenseForm } from "@/features/licenses/LicenseActions";
import { orgScope, requireUser } from "@/lib/server/auth";

const ACTION_LABELS: Record<string, string> = {
  "license.create": "Created",
  "license.enable": "Turned on",
  "license.disable": "Turned off",
  "license.update-expiry": "Duration changed",
  "license.reset-binding": "PC binding reset",
  "license.activated": "Activated on a PC",
  "license.reactivated": "Re-activated on the same PC",
};

/** YYYY-MM-DD in WIB, for <input type="date">. */
function toDateInput(d: Date | null): string | null {
  return d ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(d) : null;
}

export default async function LicenseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const db = getDb();
  const license = await db.license.findFirst({
    where: { id, ...orgScope(user) },
    include: { organization: { select: { id: true, name: true } }, device: true },
  });
  if (!license) notFound();
  const history = await db.auditLog.findMany({
    where: { targetType: "License", targetId: license.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <>
      <PageHeader
        title={license.label}
        description={`${license.organization.name} · key ending in ${license.keyHint}`}
        actions={
          <Link href="/licenses" className="text-sm text-zinc-500 hover:text-zinc-900">
            ← All licenses
          </Link>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardTitle>Status</CardTitle>
          <dl className="space-y-3 text-sm">
            <Row label="Status">
              <LicenseStatusBadge license={license} />
            </Row>
            {!license.enabled && license.disabledReason ? <Row label="Reason">{license.disabledReason}</Row> : null}
            <Row label="Duration">
              <LicenseTerm license={license} />
            </Row>
            <Row label="Created">{formatDate(license.createdAt)}</Row>
          </dl>
          {isAdmin ? (
            <div className="mt-6 border-t border-zinc-100 pt-5">
              <ToggleLicenseForm licenseId={license.id} enabled={license.enabled} />
            </div>
          ) : null}
        </Card>

        <Card>
          <CardTitle>Booth PC</CardTitle>
          {license.device ? (
            <dl className="space-y-3 text-sm">
              <Row label="Name">{license.device.name}</Row>
              <Row label="Connection">
                <OnlineBadge lastSeenAt={license.device.lastSeenAt} />
              </Row>
              <Row label="Last seen">{formatDateTime(license.device.lastSeenAt)}</Row>
              <Row label="App version">{license.device.appVersion ?? "—"}</Row>
              <Row label="Activated">{formatDateTime(license.device.activatedAt)}</Row>
              <Row label="Hardware ID">
                <span className="font-mono text-xs break-all">{license.device.hardwareId}</span>
              </Row>
            </dl>
          ) : (
            <p className="text-sm text-zinc-500">
              Not activated yet. Enter the key in the desktop app on the booth PC to bind it.
            </p>
          )}
          {isAdmin && license.device ? (
            <div className="mt-6 border-t border-zinc-100 pt-5">
              <ResetBindingForm licenseId={license.id} />
              <p className="mt-2 text-xs text-zinc-500">Use this to move the license to a different PC.</p>
            </div>
          ) : null}
        </Card>

        {isAdmin ? (
          <Card>
            <CardTitle>Duration</CardTitle>
            <ExpiryForm licenseId={license.id} type={license.type} expiresAt={toDateInput(license.expiresAt)} />
          </Card>
        ) : null}
      </div>

      <Card className="mt-6">
        <CardTitle>History</CardTitle>
        <Table head={["When", "What", "By"]}>
          {history.map((h) => (
            <tr key={h.id}>
              <Td className="whitespace-nowrap">{formatDateTime(h.createdAt)}</Td>
              <Td>
                {ACTION_LABELS[h.action] ?? h.action}
                {h.action === "license.disable" && h.details && typeof h.details === "object" && "reason" in h.details && h.details.reason
                  ? ` — ${String(h.details.reason)}`
                  : null}
              </Td>
              <Td>{h.actorEmail ?? "Booth PC"}</Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right text-zinc-900">{children}</dd>
    </div>
  );
}
