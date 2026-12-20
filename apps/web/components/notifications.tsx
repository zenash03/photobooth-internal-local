import Link from "next/link";
import type { Severity } from "@memori-abadi/database";
import { Badge, EmptyState, cx, formatDateTime } from "@/components/ui";

const SEVERITY: Record<Severity, { tone: "red" | "amber" | "blue"; label: string; icon: string }> = {
  CRITICAL: { tone: "red", label: "Critical", icon: "●" },
  WARNING: { tone: "amber", label: "Warning", icon: "▲" },
  INFO: { tone: "blue", label: "Info", icon: "i" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const s = SEVERITY[severity];
  return (
    <Badge tone={s.tone}>
      <span aria-hidden className="mr-1 text-[10px]">
        {s.icon}
      </span>
      {s.label}
    </Badge>
  );
}

export type NotificationItem = {
  id: string;
  severity: Severity;
  title: string;
  body: string | null;
  createdAt: Date;
  occurrences: number;
  lastOccurredAt: Date;
  unread: boolean;
  photobox: { id: string; name: string } | null;
};

/** `base` is the tenant path (/t/slug), for links to the photobox. */
export function NotificationList({ items, base, showPhotobox = true }: { items: NotificationItem[]; base: string; showPhotobox?: boolean }) {
  if (items.length === 0) return <EmptyState title="All quiet">No notifications yet. Problems with cameras, printers, prints and payments show up here.</EmptyState>;
  return (
    <ul className="divide-y divide-line">
      {items.map((n) => (
        <li key={n.id} className={cx("flex items-start gap-4 px-2 py-3", n.unread && "bg-brand-50/50")}>
          <div className="w-24 shrink-0 pt-0.5">
            <SeverityBadge severity={n.severity} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={cx("text-sm text-ink", n.unread && "font-semibold")}>
              {n.unread ? <span className="sr-only">Unread: </span> : null}
              {n.title}
              {n.occurrences > 1 ? (
                <span className="ml-2 rounded bg-cream-200 px-1.5 py-0.5 text-xs font-medium text-muted">×{n.occurrences}</span>
              ) : null}
            </p>
            {n.body ? <p className="mt-0.5 text-sm text-muted">{n.body}</p> : null}
            <p className="mt-1 text-xs text-muted">
              {formatDateTime(n.createdAt)}
              {n.occurrences > 1 ? ` · last ${formatDateTime(n.lastOccurredAt)}` : null}
              {showPhotobox && n.photobox ? (
                <>
                  {" · "}
                  <Link href={`${base}/photoboxes/${n.photobox.id}`} className="hover:underline">
                    {n.photobox.name}
                  </Link>
                </>
              ) : null}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}
