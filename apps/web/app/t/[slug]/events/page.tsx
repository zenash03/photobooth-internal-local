import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { framePreviewUrl } from "@/components/frames";
import { eventsOf } from "@/lib/server/event-pages";
import { getPrisma } from "@memori-abadi/database";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Events" };
export const instant = false;

const WHEN = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

function span(a: Date, b: Date) {
  return DAY.format(a) === DAY.format(b) ? `${WHEN.format(a)} – ${TIME.format(b)} WIB` : `${WHEN.format(a)} – ${WHEN.format(b)} WIB`;
}

export default async function EventsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { slug } = await params;
  const { saved } = await searchParams;
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}/events`;
  if (!canManage(ctx.role)) {
    return (
      <>
        <PageHeader title="Events" />
        <Card>
          <EmptyState title="Owners and admins only">Ask an owner of {ctx.tenant.name} to set up events.</EmptyState>
        </Card>
      </>
    );
  }
  const [events, boxCount] = await Promise.all([eventsOf(ctx.tenant.id), getPrisma().photobox.count({ where: { organizationId: ctx.tenant.id } })]);
  const groups = [
    { key: "live", title: "Live now", items: events.filter((e) => e.status === "live") },
    { key: "upcoming", title: "Upcoming", items: events.filter((e) => e.status === "upcoming") },
    { key: "ended", title: "Ended", items: events.filter((e) => e.status === "ended").reverse() },
  ] as const;
  return (
    <>
      <PageHeader
        title="Events"
        description="For a wedding, a party or a company event: from start to end, the chosen photoboxes show only the event's frames and its look, then go back to normal on their own."
        actions={<ButtonLink href={`${base}/new`} data-testid="new-event">+ New event</ButtonLink>}
      />
      {saved ? (
        <p className="mb-4 rounded-xl bg-ok/10 px-4 py-3 text-sm text-ok ring-1 ring-ok/30" data-testid="event-saved">
          Event saved. Booths follow it within about 5 minutes of its start and end.
        </p>
      ) : null}
      {events.length === 0 ? (
        <Card>
          <EmptyState title="No events yet">
            Plan one ahead: choose the dates, the photoboxes, the frames and the look. Nothing changes on the booths until it starts.
            <div className="mt-4 flex justify-center">
              <ButtonLink href={`${base}/new`}>Plan an event</ButtonLink>
            </div>
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-8">
          {groups.map((g) =>
            g.items.length ? (
              <section key={g.key}>
                <h2 className="mb-3 font-display text-base font-semibold text-ink">{g.title}</h2>
                <div className="grid gap-4 lg:grid-cols-2">
                  {g.items.map((e) => (
                    <Link key={e.id} href={`${base}/${e.id}`} className="block" data-testid="event-card">
                      <Card className={`h-full transition hover:shadow-[var(--shadow-lift)] ${e.status === "ended" ? "opacity-70" : ""}`}>
                        <div className="flex items-start gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-lg font-semibold text-ink">{e.name}</p>
                            <p className="mt-0.5 text-sm text-muted">{span(e.startsAt, e.endsAt)}</p>
                          </div>
                          <Badge tone={e.status === "live" ? "green" : e.status === "upcoming" ? "amber" : "zinc"}>
                            {e.status === "live" ? "Live now" : e.status === "upcoming" ? "Upcoming" : "Ended"}
                          </Badge>
                        </div>
                        <div className="mt-4 flex items-center gap-2">
                          {e.frames.slice(0, 6).map((f) => (
                            <span key={f.id} className="flex h-16 w-12 items-center justify-center rounded bg-cream-200 p-0.5">
                              {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the session */}
                              <img src={framePreviewUrl(f)} alt="" className="max-h-full max-w-full rounded-sm" />
                            </span>
                          ))}
                          {e.frames.length > 6 ? <span className="text-xs text-muted">+{e.frames.length - 6}</span> : null}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <Badge>{e.photoboxIds.length === 0 ? `All photoboxes (${boxCount})` : `${e.photoboxIds.length} photobox${e.photoboxIds.length === 1 ? "" : "es"}`}</Badge>
                          <Badge tone="blue">{e.frames.length ? `${e.frames.length} frame${e.frames.length === 1 ? "" : "s"}` : "Usual frames"}</Badge>
                          <Badge tone="brand">{e.boothTheme ? `Look: ${e.boothTheme.name}` : "Usual look"}</Badge>
                        </div>
                      </Card>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </div>
      )}
    </>
  );
}
