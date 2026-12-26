import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPrisma } from "@memori-abadi/database";
import { Badge, Card, CardTitle, PageHeader, Table, Td, formatDateTime } from "@/components/ui";
import { AssignVoucherForm, DisableVoucherForm } from "@/features/vouchers/VoucherForms";
import { canManage, requireTenant } from "@/lib/server/tenant";
import { getVoucherDetail, relatedPrintEvents, revealVoucherCode } from "@/lib/server/vouchers/service";

export const metadata: Metadata = { title: "Voucher" };
export const instant = false;

export default async function VoucherDetailPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  const voucher = await getVoucherDetail(ctx.tenant.id, id);
  if (!voucher) notFound();
  const manage = canManage(ctx.role);
  const confirmed = voucher.redemptions.find((row) => row.status === "CONFIRMED");
  const boothSessionId = confirmed?.boothSessionId ?? confirmed?.guestSession?.boothSessionId ?? null;
  const prints = await relatedPrintEvents(voucher.photoboxId, boothSessionId);
  const photoboxes = manage
    ? await getPrisma().photobox.findMany({
        where: { organizationId: ctx.tenant.id },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      })
    : [];

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href={`/t/${slug}/vouchers`} className="text-sm text-muted hover:text-ink">
            ← Vouchers
          </Link>
        }
        title={manage ? revealVoucherCode(voucher) : `Voucher ••••${voucher.codeHint}`}
        description="Redemption confirms Cloud accepted the voucher. It is not proof that a print succeeded."
      />

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardTitle>Details</CardTitle>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">Photobox</dt>
              <dd>
                <Link href={`/t/${slug}/photoboxes/${voucher.photobox.id}/vouchers`} className="font-medium text-ink hover:underline">
                  {voucher.photobox.name}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-muted">Status</dt>
              <dd>
                <Badge>{voucher.status}</Badge>
              </dd>
            </div>
            <div>
              <dt className="text-muted">Created</dt>
              <dd>{formatDateTime(voucher.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted">Expires</dt>
              <dd>{formatDateTime(voucher.expiresAt)}</dd>
            </div>
            <div>
              <dt className="text-muted">Redeemed</dt>
              <dd>{formatDateTime(voucher.redeemedAt)}</dd>
            </div>
            <div>
              <dt className="text-muted">Batch</dt>
              <dd>{voucher.batchId ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Session</dt>
              <dd>{boothSessionId ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Version</dt>
              <dd>{voucher.version}</dd>
            </div>
          </dl>
        </Card>

        {manage && voucher.status === "UNUSED" ? (
          <div className="space-y-6">
            <Card>
              <CardTitle>Assignment</CardTitle>
              <AssignVoucherForm slug={slug} voucherId={voucher.id} photoboxes={photoboxes} currentPhotoboxId={voucher.photoboxId} />
            </Card>
            <Card>
              <CardTitle>Disable</CardTitle>
              <DisableVoucherForm slug={slug} voucherId={voucher.id} />
            </Card>
          </div>
        ) : null}
      </div>

      <Card className="mt-6">
        <CardTitle>Redemption history</CardTitle>
        {voucher.redemptions.length ? (
          <Table head={["Event", "Status", "Source", "Redeemed", "Confirmed", "Session", "Reason"]}>
            {voucher.redemptions.map((row) => (
              <tr key={row.id}>
                <Td className="font-mono text-xs">{row.eventId}</Td>
                <Td>{row.status}</Td>
                <Td>{row.source}</Td>
                <Td>{formatDateTime(row.redeemedAt)}</Td>
                <Td>{formatDateTime(row.confirmedAt)}</Td>
                <Td>{row.boothSessionId ?? row.guestSession?.boothSessionId ?? "—"}</Td>
                <Td>{row.conflictReason ?? "—"}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-sm text-muted">No redemption events yet.</p>
        )}
      </Card>

      <Card className="mt-6">
        <CardTitle>Associated print events</CardTitle>
        <p className="mb-3 text-sm text-muted">Print reporting still comes from device logs. These rows appear only when a matching session id was recorded.</p>
        {prints.length ? (
          <Table head={["When", "Event", "Sheets", "Frame", "Message"]}>
            {prints.map((row) => (
              <tr key={row.id}>
                <Td>{formatDateTime(row.at)}</Td>
                <Td>{row.event}</Td>
                <Td>{row.quantity ?? "—"}</Td>
                <Td>{row.frameName ?? "—"}</Td>
                <Td>{row.message}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-sm text-muted">No print events linked to this voucher.</p>
        )}
      </Card>
    </>
  );
}
