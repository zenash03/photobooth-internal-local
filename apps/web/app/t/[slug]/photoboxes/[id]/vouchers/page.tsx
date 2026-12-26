import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardTitle, EmptyState, Stat, Table, Td, formatDateTime } from "@/components/ui";
import { CreateVoucherBatchForm, CreateVoucherForm } from "@/features/vouchers/VoucherForms";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { canManage, requireTenant } from "@/lib/server/tenant";
import { listVouchers, revealVoucherCode, voucherStatsByPhotobox } from "@/lib/server/vouchers/service";

export const metadata: Metadata = { title: "Photobox vouchers" };
export const instant = false;

const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

export default async function PhotoboxVouchersPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const manage = canManage(ctx.role);
  const [stats, vouchers] = await Promise.all([
    voucherStatsByPhotobox(ctx.tenant.id),
    listVouchers({ organizationId: ctx.tenant.id, photoboxId: box.id }),
  ]);
  const row = stats.find((item) => item.photoboxId === box.id);

  return (
    <>
      {row ? (
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Allocated" value={row.total} />
          <Stat label="Unused" value={row.unused} />
          <Stat label="Redeemed" value={row.redeemed} />
          <Stat label="Expired" value={row.expired} />
          <Stat label="Disabled" value={row.disabled} />
          <Stat label="Pending sync" value={row.pendingSync} />
          <Stat label="Redemption rate" value={pct.format(row.redemptionRate)} />
        </div>
      ) : null}

      {manage ? (
        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardTitle>Create a voucher</CardTitle>
            <CreateVoucherForm slug={slug} photoboxes={[{ id: box.id, name: box.name }]} defaultPhotoboxId={box.id} />
          </Card>
          <Card>
            <CardTitle>Generate a batch</CardTitle>
            <CreateVoucherBatchForm slug={slug} photoboxes={[{ id: box.id, name: box.name }]} defaultPhotoboxId={box.id} />
          </Card>
        </div>
      ) : null}

      <Card>
        <CardTitle>Inventory</CardTitle>
        {vouchers.length ? (
          <Table head={["Code", "Status", "Created", "Expires", "Redeemed"]}>
            {vouchers.map((voucher) => (
              <tr key={voucher.id}>
                <Td>
                  <Link href={`/t/${slug}/vouchers/${voucher.id}`} className="font-mono font-semibold hover:underline">
                    {manage ? revealVoucherCode(voucher) : `••••${voucher.codeHint}`}
                  </Link>
                </Td>
                <Td>
                  <Badge>{voucher.status}</Badge>
                </Td>
                <Td>{formatDateTime(voucher.createdAt)}</Td>
                <Td>{formatDateTime(voucher.expiresAt)}</Td>
                <Td>{formatDateTime(voucher.redeemedAt)}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState title="No vouchers">This photobox has no voucher inventory yet.</EmptyState>
        )}
      </Card>
    </>
  );
}
