import type { Metadata } from "next";
import Link from "next/link";
import { StatusDot } from "@/components/photobox";
import { Badge, Card, EmptyState, PageHeader, Table, Td, timeAgo } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { photoboxSummaries } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Photoboxes" };
export const instant = false;

export default async function PhotoboxesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}`;
  const boxes = await photoboxSummaries(ctx.tenant.id);
  return (
    <>
      <PageHeader
        title="Photoboxes"
        description="Every booth running the desktop app with one of your licenses. Open one to see its monitoring, revenue, prints and frames."
      />
      <Card>
        {boxes.length ? (
          <Table head={["Photobox", "Status", "Issues", { label: "Revenue today", align: "right" }, { label: "Prints today", align: "right" }, "Paper", "Last seen"]}>
            {boxes.map((b) => (
              <tr key={b.id} className="hover:bg-cream/60">
                <Td>
                  <Link href={`${base}/photoboxes/${b.id}`} className="font-semibold text-ink hover:text-brand-600">
                    {b.name}
                  </Link>
                  <div className="text-xs text-muted">{b.location ?? "No location"}</div>
                </Td>
                <Td><StatusDot status={b.status} /></Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {b.licenseOff && b.status !== "never" ? <Badge tone="red">✕ License off</Badge> : null}
                    {b.issues.map((i) => (
                      <Badge key={i.label} tone={i.severity === "CRITICAL" ? "red" : "amber"}>
                        {i.severity === "CRITICAL" ? "✕" : "▲"} {i.label}
                      </Badge>
                    ))}
                    {!b.issues.length && !(b.licenseOff && b.status !== "never") ? <span className="text-muted">—</span> : null}
                  </div>
                </Td>
                <Td className="text-right tabular-nums">{formatIdr(b.paidToday ?? 0)}</Td>
                <Td className="text-right tabular-nums">{b.printsToday ?? 0}</Td>
                <Td className="tabular-nums">{b.health?.printer?.mediaRemaining ?? "—"}</Td>
                <Td className="whitespace-nowrap text-muted">{timeAgo(b.lastSeenAt)}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState title="No photoboxes yet">
            Get a license key on the <Link href={`${base}/licenses`} className="font-semibold text-brand-600 hover:underline">Licenses</Link> page and enter it in the
            desktop app. The booth shows up here when it activates.
          </EmptyState>
        )}
      </Card>
    </>
  );
}
