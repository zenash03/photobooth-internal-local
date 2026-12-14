import Link from "next/link";
import type { Severity } from "@snap2snap/database";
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
  device: { id: string; name: string } | null;
};

export function NotificationList({ items, showDevice = true }: { items: NotificationItem[]; showDevice?: boolean }) {
  if (items.length === 0) return <EmptyState>No notifications.</EmptyState>;
  return (
    <ul className="divide-y divide-zinc-100">
      {items.map((n) => (
        <li key={n.id} className={cx("flex items-start gap-4 px-2 py-3", n.unread && "bg-sky-50/50")}>
          <div className="w-24 shrink-0 pt-0.5">
            <SeverityBadge severity={n.severity} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={cx("text-sm text-zinc-900", n.unread && "font-semibold")}>
              {n.unread ? <span className="sr-only">Unread: </span> : null}
              {n.title}
              {n.occurrences > 1 ? (
                <span className="ml-2 rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-700">×{n.occurrences}</span>
              ) : null}
            </p>
            {n.body ? <p className="mt-0.5 text-sm text-zinc-600">{n.body}</p> : null}
            <p className="mt-1 text-xs text-zinc-500">
              {formatDateTime(n.createdAt)}
              {n.occurrences > 1 ? ` · last ${formatDateTime(n.lastOccurredAt)}` : null}
              {showDevice && n.device ? (
                <>
                  {" · "}
                  <Link href={`/booths/${n.device.id}`} className="hover:underline">
                    {n.device.name}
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
