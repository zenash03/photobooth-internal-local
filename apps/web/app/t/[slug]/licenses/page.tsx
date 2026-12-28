import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma } from "@memori-abadi/database";
import { MoreLink, Signal } from "@/components/photobox";
import { LicenseStatusBadge, LicenseTerm } from "@/components/status";
import { Card, CardTitle, EmptyState, PageHeader, formatDate, formatDateTime, timeAgo } from "@/components/ui";
import { declineRequest } from "@/features/licenses/actions";
import { CreateLicenseForm, ExpiryForm, RequestLicenseForm, ResetBindingForm, ToggleLicenseForm } from "@/features/licenses/LicenseForms";
import { licenseState } from "@/lib/server/licenses";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Licenses" };
export const instant = false;

const wibDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jakarta" });

export default function LicensesPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ request?: string }>;
}) {
  return (
    <Suspense fallback={<p className="label">Loading licenses…</p>}>
      <LicensesBody params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function LicensesBody({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ request?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}`;
  const staff = ctx.viewer.isPlatformAdmin;
  const db = getPrisma();
  const [licenses, requests] = await Promise.all([
    db.license.findMany({
      where: { organizationId: ctx.tenant.id },
      include: { photobox: { select: { id: true, name: true, lastSeenAt: true, hardwareId: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.licenseRequest.findMany({ where: { organizationId: ctx.tenant.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const pending = requests.filter((r) => r.status === "PENDING");
  const decided = requests.filter((r) => r.status !== "PENDING");
  const fulfilling = staff ? pending.find((r) => r.id === sp.request) : undefined;
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * 86400_000);

  return (
    <>
      <PageHeader
        eyebrow="Licenses · one key per photobox"
        title="Licenses"
        description={
          staff
            ? "You are signed in as MemoriAbadi staff: you can generate keys, turn licenses on or off, change their duration and move them to another PC."
            : "Each photobox needs its own license key. Enter the key in the desktop app to activate it. Turning keys on or off and renewals are handled by the MemoriAbadi team."
        }
      />

      {staff ? (
        <Card className="mb-6" id="issue">
          <CardTitle>
            {fulfilling ? `Issue a key for the request “${fulfilling.photoboxName}”` : `Generate a license for ${ctx.tenant.name}`}
          </CardTitle>
          {fulfilling?.note ? <p className="-mt-2 mb-4 text-sm text-muted">Their note: “{fulfilling.note}”</p> : null}
          {/* Stays mounted after the request is fulfilled, so the one-time key stays on screen. */}
          <CreateLicenseForm slug={slug} {...(fulfilling ? { requestId: fulfilling.id, defaultLabel: fulfilling.photoboxName } : {})} />
        </Card>
      ) : canManage(ctx.role) ? (
        <Card className="mb-6">
          <CardTitle>Request a license</CardTitle>
          <RequestLicenseForm slug={slug} />
        </Card>
      ) : null}

      {pending.length ? (
        <Card className="mb-6">
          <CardTitle>Open requests</CardTitle>
          <ul className="-mt-4 divide-y divide-line">
            {pending.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm text-ink">
                    <span className="num mr-2 text-muted">{r.quantity}×</span>
                    <span className="font-medium">{r.photoboxName}</span>
                    {r.note ? <span className="text-muted"> · “{r.note}”</span> : null}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 font-mono text-xs text-muted">
                    <span>
                      {r.requestedBy} · {timeAgo(r.createdAt)}
                    </span>
                    <Signal tone="warn">Waiting for MemoriAbadi</Signal>
                  </p>
                </div>
                {staff ? (
                  <div className="mt-2 flex items-center gap-4">
                    <MoreLink href={`${base}/licenses?request=${r.id}#issue`}>Issue key</MoreLink>
                    <form action={declineRequest.bind(null, slug)}>
                      <input type="hidden" name="requestId" value={r.id} />
                      <button type="submit" className="font-mono text-[0.6875rem] tracking-[0.06em] text-bad uppercase underline-offset-4 hover:underline">Decline</button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card>
        <CardTitle action={<span className="num text-xs text-muted">{licenses.length} keys</span>}>Your licenses</CardTitle>
        {licenses.length === 0 ? (
          <EmptyState title="No licenses yet">
            {staff ? "Generate the first key above." : "Request one above. Once our team sends you the key, enter it in the photobox desktop app."}
          </EmptyState>
        ) : (
          <ul className="-mt-4 divide-y divide-line">
            {licenses.map((l) => {
              const state = licenseState(l, now);
              const soon = state.status === "active" && l.type === "EXPIRING" && l.expiresAt && l.expiresAt <= in30;
              return (
                <li key={l.id} id={l.id} className="scroll-mt-24 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink">
                        <span className="font-medium">{l.label}</span>
                        <LicenseStatusBadge license={l} />
                        {soon ? <Signal tone="warn">Ends {formatDate(l.expiresAt)}</Signal> : null}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span className="border border-line-strong bg-cream px-1.5 font-mono text-[0.75rem] tracking-[0.04em] text-ink">S2S-…-{l.keyHint}</span>
                        <span className="font-mono">
                          <LicenseTerm license={l} /> · created {formatDate(l.createdAt)}
                        </span>
                      </p>
                      {state.status === "disabled" && l.disabledReason ? <p className="mt-1 text-sm text-bad">Off: {l.disabledReason}</p> : null}
                    </div>
                    <div className="text-right text-sm">
                      {l.photobox ? (
                        <>
                          <p className="label">Bound to</p>
                          <Link href={`${base}/photoboxes/${l.photobox.id}`} className="text-ink underline-offset-4 hover:underline">
                            {l.photobox.name} →
                          </Link>
                          <p className="font-mono text-xs text-muted">seen {timeAgo(l.photobox.lastSeenAt)}</p>
                        </>
                      ) : (
                        <Signal tone="off">Not activated on a PC yet</Signal>
                      )}
                    </div>
                  </div>
                  {staff ? (
                    <details className="mt-3 border border-line bg-cream p-4">
                      <summary className="label cursor-pointer text-ink">Manage license</summary>
                      <div className="mt-4 grid gap-6 md:grid-cols-3">
                        <ToggleLicenseForm slug={slug} licenseId={l.id} enabled={l.enabled} />
                        <ExpiryForm slug={slug} licenseId={l.id} type={l.type} expiresAt={l.expiresAt ? wibDate.format(l.expiresAt) : null} />
                        <div className="space-y-2">
                          {l.photobox ? (
                            <>
                              <p className="text-sm text-muted">
                                Bound to PC <span className="font-mono text-xs">{l.photobox.hardwareId.slice(0, 12)}…</span>
                              </p>
                              <ResetBindingForm slug={slug} licenseId={l.id} />
                            </>
                          ) : (
                            <p className="text-sm text-muted">Not bound to a PC.</p>
                          )}
                        </div>
                      </div>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {decided.length ? (
        <Card className="mt-6">
          <CardTitle>Past requests</CardTitle>
          <ul className="-mt-4 divide-y divide-line text-sm">
            {decided.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <span>
                  <span className="num mr-2 text-muted">{r.quantity}×</span>
                  {r.photoboxName}
                  {r.decisionNote ? <span className="text-muted"> · {r.decisionNote}</span> : null}
                </span>
                <span className="flex items-center gap-3">
                  {r.status === "FULFILLED" ? <Signal tone="ok">Key issued</Signal> : <Signal tone="off">Declined</Signal>}
                  <span className="font-mono text-xs text-muted">{formatDateTime(r.decidedAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
