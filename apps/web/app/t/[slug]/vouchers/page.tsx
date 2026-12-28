import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma, type VoucherStatus } from "@memori-abadi/database";
import { Badge, Button, Card, CardTitle, EmptyState, PageHeader, Table, Td, formatDateTime, inputClass } from "@/components/ui";
import { CreateVoucherBatchForm, CreateVoucherForm } from "@/features/vouchers/VoucherForms";
import { canManage, requireTenant } from "@/lib/server/tenant";
import { listVouchers, revealVoucherCode, voucherStatsByPhotobox } from "@/lib/server/vouchers/service";

export const metadata: Metadata = { title: "Vouchers" };
export const instant = false;

const STATUSES: VoucherStatus[] = ["UNUSED", "REDEEMED", "EXPIRED", "DISABLED"];
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

function statusTone(status: VoucherStatus): "green" | "blue" | "amber" | "zinc" {
  if (status === "UNUSED") return "green";
  if (status === "REDEEMED") return "blue";
  if (status === "EXPIRED") return "amber";
  return "zinc";
}

export default function VouchersPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ photoboxId?: string; status?: string; from?: string; to?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading vouchers…</p>}>
      <VouchersBody params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function VouchersBody({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ photoboxId?: string; status?: string; from?: string; to?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const manage = canManage(ctx.role);
  const photoboxes = await getPrisma().photobox.findMany({
    where: { organizationId: ctx.tenant.id },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const status = STATUSES.includes(sp.status as VoucherStatus) ? (sp.status as VoucherStatus) : undefined;
  const photoboxId = photoboxes.some((b) => b.id === sp.photoboxId) ? sp.photoboxId : undefined;
  const from = sp.from ? new Date(`${sp.from}T00:00:00+07:00`) : undefined;
  const to = sp.to ? new Date(`${sp.to}T23:59:59.999+07:00`) : undefined;
  const [stats, vouchers] = await Promise.all([
    voucherStatsByPhotobox(ctx.tenant.id),
    listVouchers({
      organizationId: ctx.tenant.id,
      ...(photoboxId ? { photoboxId } : {}),
      ...(status ? { status } : {}),
      ...(from && !Number.isNaN(from.getTime()) ? { from } : {}),
      ...(to && !Number.isNaN(to.getTime()) ? { to } : {}),
    }),
  ]);

  return (
    <>
      <PageHeader
        eyebrow="Sales · Vouchers"
        title="Vouchers"
        description="Each voucher belongs to one photobox. Booths download only their own inventory. Redeeming a voucher is not proof that a print succeeded."
      />

      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl text-ink">Per photobox</h2>
        <span className="label">Counts from Cloud, not from the booth</span>
      </div>
      <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stats.map((row) => (
          <section key={row.photoboxId} className="flex border border-line bg-paper">
            {/* Ticket stub: the photobox and its redemption rate, torn off along the dashed line. */}
            <div className="flex w-32 shrink-0 flex-col justify-between gap-3 border-r border-dashed border-line-strong p-4">
              <div className="min-w-0">
                <p className="label">Photobox</p>
                <h3 className="mt-1 font-display text-base leading-tight break-words text-ink">{row.photoboxName}</h3>
              </div>
              <div>
                <p className="num text-2xl leading-none font-medium text-ink">{pct.format(row.redemptionRate)}</p>
                <p className="label mt-1">Redeemed</p>
              </div>
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <dl className="grid flex-1 grid-cols-2 text-sm">
                {(
                  [
                    ["Allocated", row.total],
                    ["Unused", row.unused],
                    ["Redeemed", row.redeemed],
                    ["Expired", row.expired],
                    ["Disabled", row.disabled],
                    ["Pending sync", row.pendingSync],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="border-b border-line px-3 py-2 odd:border-r">
                    <dt className="label">{label}</dt>
                    <dd className="num mt-0.5 text-lg leading-tight text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              <Link href={`/t/${slug}/photoboxes/${row.photoboxId}/vouchers`} className="label px-3 py-2 text-right text-ink hover:text-brand">
                Open photobox vouchers →
              </Link>
            </div>
          </section>
        ))}
      </div>

      {manage ? (
        <Card className="mb-6">
          <CardTitle>Issue vouchers</CardTitle>
          <h3 className="label mb-3 font-sans text-ink">One voucher</h3>
          <CreateVoucherForm slug={slug} photoboxes={photoboxes} {...(photoboxId ? { defaultPhotoboxId: photoboxId } : {})} />
          <div className="-mx-5 my-5 border-t border-dashed border-line-strong" aria-hidden />
          <h3 className="label mb-3 font-sans text-ink">A batch</h3>
          <CreateVoucherBatchForm slug={slug} photoboxes={photoboxes} {...(photoboxId ? { defaultPhotoboxId: photoboxId } : {})} />
        </Card>
      ) : null}

      <Card>
        <CardTitle>Inventory</CardTitle>
        <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <label className="block text-sm">
            <span className="label mb-1.5 block text-ink">Photobox</span>
            <select name="photoboxId" defaultValue={photoboxId ?? ""} className={inputClass}>
              <option value="">All photoboxes</option>
              {photoboxes.map((box) => (
                <option key={box.id} value={box.id}>
                  {box.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="label mb-1.5 block text-ink">Status</span>
            <select name="status" defaultValue={status ?? ""} className={inputClass}>
              <option value="">All statuses</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="label mb-1.5 block text-ink">From</span>
            <input name="from" type="date" defaultValue={sp.from} className={inputClass} />
          </label>
          <label className="block text-sm">
            <span className="label mb-1.5 block text-ink">To</span>
            <input name="to" type="date" defaultValue={sp.to} className={inputClass} />
          </label>
          <Button type="submit" variant="secondary">
            Filter
          </Button>
        </form>
        {vouchers.length ? (
          <Table head={["Code", "Photobox", "Status", "Created", "Expires", "Redeemed"]}>
            {vouchers.map((voucher) => (
              <tr key={voucher.id}>
                <Td>
                  <Link href={`/t/${slug}/vouchers/${voucher.id}`} className="font-mono font-semibold tracking-[0.12em] text-ink underline-offset-4 hover:underline">
                    {manage ? revealVoucherCode(voucher) : `••••${voucher.codeHint}`}
                  </Link>
                </Td>
                <Td>{voucher.photobox.name}</Td>
                <Td>
                  <Badge tone={statusTone(voucher.status)}>{voucher.status}</Badge>
                </Td>
                <Td className="num text-xs whitespace-nowrap">{formatDateTime(voucher.createdAt)}</Td>
                <Td className="num text-xs whitespace-nowrap">{formatDateTime(voucher.expiresAt)}</Td>
                <Td className="num text-xs whitespace-nowrap">{formatDateTime(voucher.redeemedAt)}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState title="No vouchers">Create a voucher or generate a batch for a photobox.</EmptyState>
        )}
      </Card>
    </>
  );
}
