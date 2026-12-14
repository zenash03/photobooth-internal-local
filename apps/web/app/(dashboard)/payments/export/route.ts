import { getDb } from "@snap2snap/database";
import { getCurrentUser } from "@/lib/server/auth";
import { paymentFilters } from "@/lib/server/payments/filters";

const MAX_ROWS = 50_000;
const wib = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Jakarta" });

function cell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // Stop spreadsheet formula injection from booth-supplied text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV of the payments matching the page's filters (same scope rules as the page). */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const { rows, period } = paymentFilters(user, sp);
  const payments = await getDb().payment.findMany({
    where: rows,
    include: { device: { select: { name: true } }, organization: { select: { name: true } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: MAX_ROWS,
  });
  const head = ["created_wib", "paid_wib", "owner", "booth", "order_id", "amount_idr", "status", "account", "environment", "issuer", "acquirer", "midtrans_transaction_id", "session_id", "description"];
  const lines = [head.join(",")];
  for (const p of payments) {
    lines.push(
      [
        wib.format(p.createdAt),
        p.paidAt ? wib.format(p.paidAt) : "",
        p.organization.name,
        p.device.name,
        p.orderId,
        p.amount,
        p.status.toLowerCase(),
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
  const name = `payments-${period.days[0]}_${period.days.at(-1)}.csv`;
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
