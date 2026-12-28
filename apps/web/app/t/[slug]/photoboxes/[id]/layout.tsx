import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { TabLink } from "@/components/layout/TabLink";
import { Signal, StatusDot } from "@/components/photobox";
import { LicenseStatusBadge } from "@/components/status";
import { timeAgo } from "@/components/ui";
import { onlineStatus } from "@/lib/server/device-status";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

/** Auth via requireTenant → connection(); this shell cannot be an instant segment. */
export const instant = false;

export default function PhotoboxLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string; id: string }> }) {
  return (
    <Suspense fallback={<p className="label">Loading photobox…</p>}>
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
  const meta = [box.location, box.os, box.appVersion ? `app v${box.appVersion}` : null].filter(Boolean);
  return (
    <>
      <div className="mb-5 border-b border-ink pb-4">
        <p className="label">
          <Link href={`/t/${slug}/photoboxes`} className="hover:text-ink hover:underline hover:underline-offset-4">
            ← Photoboxes
          </Link>
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-[1.75rem] leading-[1.15] text-ink sm:text-[2rem]">{box.name}</h1>
            <p className="mt-1.5 font-mono text-xs text-muted">{meta.length ? meta.join(" · ") : "No details reported yet"}</p>
          </div>
          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
            <div className="flex items-center gap-2">
              <dt className="label">Status</dt>
              <dd><StatusDot status={status} /></dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="label">License</dt>
              <dd>
                {box.license ? (
                  <Link href={`/t/${slug}/licenses#${box.license.id}`} className="hover:underline hover:underline-offset-4">
                    <LicenseStatusBadge license={box.license} />
                  </Link>
                ) : (
                  <Signal tone="off">None bound</Signal>
                )}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <dt className="label">Seen</dt>
              <dd className="font-mono text-xs text-ink">{timeAgo(box.lastSeenAt)}</dd>
            </div>
          </dl>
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
