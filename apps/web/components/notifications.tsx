import Link from "next/link";
import type { Severity } from "@memori-abadi/database";
import { Signal, type SignalTone } from "@/components/photobox";
import { EmptyState, cx, formatDateTime } from "@/components/ui";

const SEVERITY: Record<Severity, { tone: SignalTone; label: string; bar: string }> = {
  CRITICAL: { tone: "bad", label: "Critical", bar: "border-l-bad" },
  WARNING: { tone: "warn", label: "Warning", bar: "border-l-warn" },
  INFO: { tone: "off", label: "Info", bar: "border-l-line-strong" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const s = SEVERITY[severity];
  return <Signal tone={s.tone}>{s.label}</Signal>;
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

/**
 * A log of tickets: severity as the left bar, time in mono. Sits flush under a `CardTitle` inside a `Card`.
 * `base` is the tenant path (/t/slug), for links to the photobox.
 */
export function NotificationList({ items, base, showPhotobox = true }: { items: NotificationItem[]; base: string; showPhotobox?: boolean }) {
  if (items.length === 0) return <EmptyState title="Nothing to report">No notifications yet. Problems with cameras, printers, prints and payments show up here.</EmptyState>;
  return (
    <ul className="-mx-5 -mt-4 -mb-5 divide-y divide-line">
      {items.map((n) => (
        <li
          key={n.id}
          className={cx(
            "grid gap-x-5 gap-y-1 border-l-[3px] py-3 pr-5 pl-[17px] sm:grid-cols-[11.5rem_6.5rem_1fr]",
            SEVERITY[n.severity].bar,
          )}
        >
          <p className="font-mono text-xs leading-5 text-muted">{formatDateTime(n.createdAt)}</p>
          <div>
            <SeverityBadge severity={n.severity} />
          </div>
          <div className="min-w-0">
            <p className={cx("text-sm leading-5 text-ink", n.unread && "font-semibold")}>
              {n.unread ? <span className="sr-only">Unread: </span> : null}
              {n.unread ? (
                <span aria-hidden className="mr-2 inline-block bg-brand px-1 align-[1px] font-mono text-[0.625rem] leading-4 font-medium tracking-[0.06em] text-paper">
                  NEW
                </span>
              ) : null}
              {n.title}
              {n.occurrences > 1 ? <span className="num ml-2 text-xs font-normal text-muted">×{n.occurrences}</span> : null}
            </p>
            {n.body ? <p className="mt-0.5 text-sm text-muted">{n.body}</p> : null}
            {(n.occurrences > 1 || (showPhotobox && n.photobox)) ? (
              <p className="mt-1 font-mono text-[0.6875rem] text-muted">
                {n.occurrences > 1 ? `last ${formatDateTime(n.lastOccurredAt)}` : null}
                {n.occurrences > 1 && showPhotobox && n.photobox ? " · " : null}
                {showPhotobox && n.photobox ? (
                  <Link href={`${base}/photoboxes/${n.photobox.id}`} className="text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink">
                    {n.photobox.name}
                  </Link>
                ) : null}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
