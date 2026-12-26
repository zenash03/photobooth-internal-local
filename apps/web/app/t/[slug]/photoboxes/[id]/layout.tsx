import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { TabLink } from "@/components/layout/TabLink";
import { StatusDot } from "@/components/photobox";
import { LicenseStatusBadge } from "@/components/status";
import { Badge, timeAgo } from "@/components/ui";
import { onlineStatus } from "@/lib/server/device-status";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

/** Auth via requireTenant → connection(); this shell cannot be an instant segment. */
export const instant = false;

export default function PhotoboxLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string; id: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <PhotoboxShell params={params}>{children}</PhotoboxShell>
    </Suspense>
  );
}

async function PhotoboxShell({ children, params }: { children: ReactNode; params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const base = `/t/${slug}/photoboxes/${box.id}`;
  const status = box.licenseId ? onlineStatus(box.lastSeenAt) : "never";
  return (
    <>
      <Link href={`/t/${slug}/photoboxes`} className="text-sm text-muted hover:text-ink">
        ← All photoboxes
      </Link>
      <div className="mt-2 mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-ink sm:text-[1.7rem]">{box.name}</h1>
          <p className="mt-1 text-sm text-muted">
            {[box.location, box.os, box.appVersion ? `app v${box.appVersion}` : null].filter(Boolean).join(" · ") || "No details reported yet"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusDot status={status} />
          {box.license ? (
            <Link href={`/t/${slug}/licenses#${box.license.id}`} className="inline-flex items-center gap-1.5 text-muted hover:text-ink">
              License <LicenseStatusBadge license={box.license} />
            </Link>
          ) : (
            <Badge>No license bound</Badge>
          )}
          <span className="text-muted">Seen {timeAgo(box.lastSeenAt)}</span>
        </div>
      </div>
      <nav aria-label="Photobox sections" className="mb-6 flex gap-6 overflow-x-auto border-b border-line">
        <TabLink href={base} exact>Overview</TabLink>
        <TabLink href={`${base}/monitoring`}>Monitoring</TabLink>
        <TabLink href={`${base}/revenue`}>Revenue</TabLink>
        <TabLink href={`${base}/prints`}>Prints &amp; frames</TabLink>
        <TabLink href={`${base}/vouchers`}>Vouchers</TabLink>
        <TabLink href={`${base}/logs`}>Logs</TabLink>
      </nav>
      {children}
    </>
  );
}
