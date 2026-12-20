import { getPrisma } from "@memori-abadi/database";
import { paymentFilters } from "@/lib/server/payments/filters";
import { findTenant } from "@/lib/server/tenant";

const MAX_ROWS = 50_000;
const wib = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Jakarta" });

function cell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Stop spreadsheet formula injection from booth-supplied text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV of the tenant's payments matching the revenue page's filters. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const ctx = await findTenant(slug);
  if (!ctx) return new Response("Not found", { status: 404 });
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const { rows, period } = paymentFilters(ctx.tenant.id, sp);
  const payments = await getPrisma().payment.findMany({
    where: rows,
    include: { photobox: { select: { name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: MAX_ROWS,
  });
  const head = ["created_wib", "paid_wib", "photobox", "order_id", "amount_idr", "status", "frame", "account", "environment", "issuer", "acquirer", "midtrans_transaction_id", "session_id", "description"];
  const lines = [head.join(",")];
  for (const p of payments) {
    lines.push(
      [
        wib.format(p.createdAt),
        p.paidAt ? wib.format(p.paidAt) : "",
        p.photobox.name,
        p.orderId,
        p.amount,
        p.status.toLowerCase(),
        p.frameName,
        p.mode.toLowerCase(),
        p.environment.toLowerCase(),
        p.issuer,
        p.acquirer,
        p.midtransTransactionId,
        p.sessionId,
        p.description,
      ]
        .map(cell)
        .join(","),
    );
  }
  const name = `${ctx.tenant.slug}-payments-${period.days[0]}_${period.days.at(-1)}.csv`;
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
