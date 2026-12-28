import type { Metadata } from "next";
import Link from "next/link";
import type { Severity } from "@memori-abadi/database";
import { NotificationList } from "@/components/notifications";
import { Button, Card, CardTitle, PageHeader, cx } from "@/components/ui";
import { markAllRead } from "@/features/notifications/actions";
import { listNotifications } from "@/lib/server/notifications";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Notifications" };
export const instant = false;

const MARK: Record<Severity, string> = { CRITICAL: "bg-bad", WARNING: "bg-warn", INFO: "ring-1 ring-inset ring-line-strong" };

const FILTERS: Array<{ value: Severity | undefined; label: string }> = [
  { value: undefined, label: "All" },
  { value: "CRITICAL", label: "Critical" },
  { value: "WARNING", label: "Warning" },
  { value: "INFO", label: "Info" },
];

export default async function NotificationsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ severity?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}`;
  const severity = FILTERS.find((f) => f.value === sp.severity)?.value;
  const items = await listNotifications(ctx, { severity });
  const unread = items.filter((n) => n.unread).length;

  return (
    <>
      <PageHeader
        eyebrow="Notifications · kept 90 days"
        title="Notifications"
        description="Photoboxes going offline or coming back; camera, printer, paper and disk problems; failed captures and prints; app errors."
        actions={
          ctx.role === "PLATFORM" ? null : (
            <form action={markAllRead.bind(null, slug)}>
              <Button type="submit" variant="secondary">Mark all as read</Button>
            </form>
          )
        }
      />
      <nav aria-label="Filter by severity" className="mb-4 inline-flex border border-ink bg-paper">
        {FILTERS.map((f) => (
          <Link
            key={f.label}
            href={f.value ? `${base}/notifications?severity=${f.value}` : `${base}/notifications`}
            aria-current={f.value === severity ? "page" : undefined}
            className={cx(
              "flex items-center gap-2 border-r border-ink px-3.5 py-1.5 text-sm transition-colors last:border-r-0",
              f.value === severity ? "bg-ink text-paper" : "text-ink hover:bg-cream",
            )}
          >
            {f.value ? <span aria-hidden className={cx("size-2", MARK[f.value])} /> : null}
            {f.label}
          </Link>
        ))}
      </nav>
      <Card>
        <CardTitle
          action={
            <span className="num text-xs text-muted">
              {items.length} shown{unread ? ` · ${unread} unread` : ""}
            </span>
          }
        >
          {severity ? `${FILTERS.find((f) => f.value === severity)!.label} notifications` : "All notifications"}
        </CardTitle>
        <NotificationList items={items} base={base} />
      </Card>
    </>
  );
}
