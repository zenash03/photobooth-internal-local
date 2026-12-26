import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma, type VoucherStatus } from "@memori-abadi/database";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Stat, Table, Td, formatDateTime, inputClass } from "@/components/ui";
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
        title="Vouchers"
        description="Each voucher belongs to one photobox. Booths download only their own inventory. Redeeming a voucher is not proof that a print succeeded."
      />

      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {stats.map((row) => (
          <Card key={row.photoboxId}>
            <CardTitle action={<Link href={`/t/${slug}/photoboxes/${row.photoboxId}/vouchers`} className="text-sm text-muted hover:text-ink">Open</Link>}>
              {row.photoboxName}
            </CardTitle>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Allocated" value={row.total} />
              <Stat label="Unused" value={row.unused} />
              <Stat label="Redeemed" value={row.redeemed} />
              <Stat label="Expired" value={row.expired} />
              <Stat label="Disabled" value={row.disabled} />
              <Stat label="Pending sync" value={row.pendingSync} />
            </div>
            <p className="mt-3 text-sm text-muted">Redemption rate {pct.format(row.redemptionRate)}</p>
          </Card>
        ))}
      </div>

      {manage ? (
        <div className="mb-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardTitle>Create a voucher</CardTitle>
            <CreateVoucherForm slug={slug} photoboxes={photoboxes} {...(photoboxId ? { defaultPhotoboxId: photoboxId } : {})} />
          </Card>
          <Card>
            <CardTitle>Generate a batch</CardTitle>
            <CreateVoucherBatchForm slug={slug} photoboxes={photoboxes} {...(photoboxId ? { defaultPhotoboxId: photoboxId } : {})} />
          </Card>
        </div>
      ) : null}

      <Card>
        <CardTitle>Inventory</CardTitle>
        <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-ink">Photobox</span>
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
            <span className="mb-1.5 block font-medium text-ink">Status</span>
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
            <span className="mb-1.5 block font-medium text-ink">From</span>
            <input name="from" type="date" defaultValue={sp.from} className={inputClass} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-ink">To</span>
            <input name="to" type="date" defaultValue={sp.to} className={inputClass} />
          </label>
          <button type="submit" className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white">
            Filter
          </button>
        </form>
        {vouchers.length ? (
          <Table head={["Code", "Photobox", "Status", "Created", "Expires", "Redeemed"]}>
            {vouchers.map((voucher) => (
              <tr key={voucher.id}>
                <Td>
                  <Link href={`/t/${slug}/vouchers/${voucher.id}`} className="font-mono font-semibold text-ink hover:underline">
                    {manage ? revealVoucherCode(voucher) : `••••${voucher.codeHint}`}
                  </Link>
                </Td>
                <Td>{voucher.photobox.name}</Td>
                <Td>
                  <Badge tone={statusTone(voucher.status)}>{voucher.status}</Badge>
                </Td>
                <Td>{formatDateTime(voucher.createdAt)}</Td>
                <Td>{formatDateTime(voucher.expiresAt)}</Td>
                <Td>{formatDateTime(voucher.redeemedAt)}</Td>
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
