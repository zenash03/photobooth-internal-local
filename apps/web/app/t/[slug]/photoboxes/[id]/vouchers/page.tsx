import type { Metadata } from "next";
import Link from "next/link";
import { Signal, type SignalTone } from "@/components/photobox";
import { Card, CardTitle, EmptyState, Table, Td, formatDateTime } from "@/components/ui";
import { CreateVoucherBatchForm, CreateVoucherForm } from "@/features/vouchers/VoucherForms";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { canManage, requireTenant } from "@/lib/server/tenant";
import { listVouchers, revealVoucherCode, voucherStatsByPhotobox } from "@/lib/server/vouchers/service";

export const metadata: Metadata = { title: "Photobox vouchers" };
export const instant = false;

const num = new Intl.NumberFormat("en-US");
const VOUCHER_TONE: Record<string, SignalTone> = { UNUSED: "ink", REDEEMED: "ok", EXPIRED: "off", DISABLED: "bad" };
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
        <dl className="mb-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4 lg:grid-cols-7">
          {[
            ["Allocated", num.format(row.total)],
            ["Unused", num.format(row.unused)],
            ["Redeemed", num.format(row.redeemed)],
            ["Expired", num.format(row.expired)],
            ["Disabled", num.format(row.disabled)],
            ["Pending sync", num.format(row.pendingSync)],
            ["Redemption rate", pct.format(row.redemptionRate)],
          ].map(([label, value]) => (
            <div key={label} className="bg-paper px-4 py-3">
              <dt className="label">{label}</dt>
              <dd className="num mt-1.5 text-2xl leading-none text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {manage ? (
        <div className="mb-6 grid gap-6">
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
        <CardTitle action={vouchers.length ? <span className="num text-xs text-muted">{vouchers.length} codes</span> : undefined}>Inventory</CardTitle>
        {vouchers.length ? (
          <Table head={["Code", "Status", "Created", "Expires", "Redeemed"]}>
            {vouchers.map((voucher) => (
              <tr key={voucher.id}>
                <Td>
                  <Link href={`/t/${slug}/vouchers/${voucher.id}`} className="font-mono text-sm tracking-[0.04em] text-ink underline-offset-4 hover:underline">
                    {manage ? revealVoucherCode(voucher) : `••••${voucher.codeHint}`}
                  </Link>
                </Td>
                <Td>
                  <Signal tone={VOUCHER_TONE[voucher.status] ?? "off"}>{voucher.status.toLowerCase()}</Signal>
                </Td>
                <Td className="font-mono text-xs whitespace-nowrap">{formatDateTime(voucher.createdAt)}</Td>
                <Td className="font-mono text-xs whitespace-nowrap">{formatDateTime(voucher.expiresAt)}</Td>
                <Td className="font-mono text-xs whitespace-nowrap">{formatDateTime(voucher.redeemedAt)}</Td>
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
