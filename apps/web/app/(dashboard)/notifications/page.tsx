import Link from "next/link";
import type { Severity } from "@snap2snap/database";
import { NotificationList } from "@/components/notifications";
import { Button, Card, PageHeader, cx } from "@/components/ui";
import { markAllRead } from "@/features/notifications/actions";
import { requireUser } from "@/lib/server/auth";
import { listNotifications } from "@/lib/server/notifications";

const FILTERS: Array<{ value: Severity | undefined; label: string }> = [
  { value: undefined, label: "All" },
  { value: "CRITICAL", label: "Critical" },
  { value: "WARNING", label: "Warning" },
  { value: "INFO", label: "Info" },
];

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ severity?: string }> }) {
  const user = await requireUser();
  const raw = (await searchParams).severity;
  const severity = FILTERS.find((f) => f.value === raw)?.value;
  const items = await listNotifications(user, { severity });

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Booths going offline or coming back, and camera, printer, paper and disk problems. Kept for 90 days."
        actions={
          <form action={markAllRead}>
            <Button type="submit" variant="secondary">
              Mark all as read
            </Button>
          </form>
        }
      />
      <div className="mb-4 flex gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.label}
            href={f.value ? `/notifications?severity=${f.value}` : "/notifications"}
            className={cx(
              "rounded-full px-3 py-1 text-sm",
              f.value === severity ? "bg-zinc-900 text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50",
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>
      <Card className="p-2">
        <NotificationList items={items} />
      </Card>
    </>
  );
}
