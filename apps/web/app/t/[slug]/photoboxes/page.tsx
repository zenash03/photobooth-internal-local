import type { Metadata } from "next";
import Link from "next/link";
import { IssueSignal, Signal, StatusDot } from "@/components/photobox";
import { Card, EmptyState, PageHeader, Table, Td, cx, timeAgo } from "@/components/ui";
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
  const online = boxes.filter((b) => b.status === "online").length;
  return (
    <>
      <PageHeader
        eyebrow={`Photoboxes · ${boxes.length} registered · ${online} online`}
        title="Photoboxes"
        description="Every booth running the desktop app with one of your licenses. Open one for its monitoring, revenue, prints and frames."
      />
      <Card>
        {boxes.length ? (
          <Table
            head={[
              "No.",
              "Photobox",
              "Status",
              "Issues",
              { label: "Revenue today", align: "right" },
              { label: "Prints today", align: "right" },
              { label: "Paper left", align: "right" },
              { label: "Last seen", align: "right" },
            ]}
          >
            {boxes.map((b, i) => {
              const licenseOff = b.licenseOff && b.status !== "never";
              const paper = b.health?.printer?.mediaRemaining;
              return (
                <tr key={b.id} className="hover:bg-cream/70">
                  <Td className="num w-12 text-xs text-muted">{String(i + 1).padStart(2, "0")}</Td>
                  <Td>
                    <Link href={`${base}/photoboxes/${b.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                      {b.name}
                    </Link>
                    <div className="text-xs text-muted">{b.location ?? "No location"}</div>
                  </Td>
                  <Td><StatusDot status={b.status} /></Td>
                  <Td>
                    <div className="flex flex-col items-start">
                      {licenseOff ? <Signal tone="bad">License off</Signal> : null}
                      {b.issues.map((issue) => (
                        <IssueSignal key={issue.label} issue={issue} />
                      ))}
                      {!b.issues.length && !licenseOff ? <span className="text-muted">—</span> : null}
                    </div>
                  </Td>
                  <Td className="num text-right">{formatIdr(b.paidToday ?? 0)}</Td>
                  <Td className="num text-right">{b.printsToday ?? 0}</Td>
                  <Td className="num text-right">
                    <span className={cx(paper != null && paper <= 20 && "font-semibold text-bad")}>{paper ?? "—"}</span>
                  </Td>
                  <Td className="text-right font-mono text-xs whitespace-nowrap text-muted">{timeAgo(b.lastSeenAt)}</Td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <EmptyState title="No photoboxes yet">
            Get a license key on the <Link href={`${base}/licenses`} className="font-medium text-ink underline underline-offset-4 hover:text-brand">Licenses</Link> page and enter it in the
            desktop app. The booth shows up here when it activates.
          </EmptyState>
        )}
      </Card>
    </>
  );
}
