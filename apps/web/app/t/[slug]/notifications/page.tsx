import type { Metadata } from "next";
import Link from "next/link";
import type { Severity } from "@memori-abadi/database";
import { NotificationList } from "@/components/notifications";
import { Button, Card, PageHeader, cx } from "@/components/ui";
import { markAllRead } from "@/features/notifications/actions";
import { listNotifications } from "@/lib/server/notifications";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Notifications" };
export const instant = false;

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

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Photoboxes going offline or coming back; camera, printer, paper and disk problems; failed captures and prints; app errors. Kept for 90 days."
        actions={
          ctx.role === "PLATFORM" ? null : (
            <form action={markAllRead.bind(null, slug)}>
              <Button type="submit" variant="secondary">Mark all as read</Button>
            </form>
          )
        }
      />
      <nav aria-label="Filter by severity" className="mb-4 inline-flex rounded-full bg-white p-1 ring-1 ring-line">
        {FILTERS.map((f) => (
          <Link
            key={f.label}
            href={f.value ? `${base}/notifications?severity=${f.value}` : `${base}/notifications`}
            aria-current={f.value === severity ? "page" : undefined}
            className={cx("rounded-full px-4 py-1.5 text-sm font-semibold", f.value === severity ? "bg-ink text-white" : "text-muted hover:text-ink")}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      <Card className="p-2">
        <NotificationList items={items} base={base} />
      </Card>
    </>
  );
}
