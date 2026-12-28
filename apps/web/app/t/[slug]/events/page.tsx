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
/** The tear-off calendar block on each booking: month, day, weekday (WIB). */
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "Asia/Jakarta" });
const DAYNUM = new Intl.DateTimeFormat("en-GB", { day: "2-digit", timeZone: "Asia/Jakarta" });
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Asia/Jakarta" });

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
        eyebrow="Bookings · Events"
        title="Events"
        description="For a wedding, a party or a company event: from start to end, the chosen photoboxes show only the event's frames and its look, then go back to normal on their own."
        actions={<ButtonLink href={`${base}/new`} data-testid="new-event">New event</ButtonLink>}
      />
      {saved ? (
        <p className="mb-6 border-l-2 border-ok bg-ok-50 px-3 py-2 text-sm text-ok" data-testid="event-saved">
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
              <section key={g.key} className="border border-line bg-paper">
                <div className="flex items-baseline justify-between gap-3 border-b border-ink px-4 py-2.5 sm:px-5">
                  <h2 className="flex items-center gap-2 font-sans text-[0.8125rem] font-semibold tracking-[0.02em] text-ink uppercase">
                    {g.key === "live" ? <span aria-hidden className="h-2 w-2 rounded-full bg-ok" /> : null}
                    {g.title}
                  </h2>
                  <span className="label">
                    {g.items.length} booking{g.items.length === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="label hidden grid-cols-[4.5rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_7rem] gap-4 border-b border-line px-5 py-1.5 md:grid">
                  <span>Date</span>
                  <span>Event</span>
                  <span>Frames</span>
                  <span>Photoboxes · look</span>
                  <span className="text-right">Status</span>
                </div>
                <ol className="divide-y divide-line">
                  {g.items.map((e) => (
                    <li key={e.id}>
                      <Link
                        href={`${base}/${e.id}`}
                        className={`grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-cream sm:px-5 md:grid-cols-[4.5rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_7rem] md:items-center ${e.status === "ended" ? "text-muted" : ""}`}
                        data-testid="event-card"
                      >
                        <span className="row-span-2 flex flex-col items-center self-start border border-ink bg-paper text-center md:row-span-1">
                          <span className="label w-full bg-ink py-0.5 text-[0.625rem] text-paper">{MONTH.format(e.startsAt)}</span>
                          <span className="num py-0.5 text-2xl leading-tight font-medium text-ink">{DAYNUM.format(e.startsAt)}</span>
                          <span className="label w-full border-t border-line py-0.5 text-[0.625rem]">{WEEKDAY.format(e.startsAt)}</span>
                        </span>
                        <span className="min-w-0">
                          <span className={`block truncate font-display text-lg ${e.status === "ended" ? "text-muted" : "text-ink"}`}>{e.name}</span>
                          <span className="num mt-0.5 block text-xs text-muted">{span(e.startsAt, e.endsAt)}</span>
                        </span>
                        <span className="col-start-2 flex items-center gap-1.5 md:col-start-auto">
                          {e.frames.length ? (
                            <>
                              {e.frames.slice(0, 5).map((f) => (
                                <span key={f.id} className="flex h-12 w-9 items-center justify-center border border-line bg-cream-200 p-0.5">
                                  {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the session */}
                                  <img src={framePreviewUrl(f)} alt="" className="max-h-full max-w-full" />
                                </span>
                              ))}
                              {e.frames.length > 5 ? <span className="num text-xs text-muted">+{e.frames.length - 5}</span> : null}
                              <span className="num ml-1 text-xs text-muted">
                                {e.frames.length} frame{e.frames.length === 1 ? "" : "s"}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-muted">Usual frames</span>
                          )}
                        </span>
                        <span className="col-start-2 text-xs md:col-start-auto">
                          <span className="block text-ink">
                            {e.photoboxIds.length === 0 ? `All photoboxes (${boxCount})` : `${e.photoboxIds.length} photobox${e.photoboxIds.length === 1 ? "" : "es"}`}
                          </span>
                          <span className="block text-muted">{e.boothTheme ? `Look: ${e.boothTheme.name}` : "Usual look"}</span>
                        </span>
                        <span className="col-start-2 md:col-start-auto md:text-right">
                          <Badge tone={e.status === "live" ? "green" : e.status === "upcoming" ? "amber" : "zinc"}>
                            {e.status === "live" ? "Live now" : e.status === "upcoming" ? "Upcoming" : "Ended"}
                          </Badge>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null,
          )}
        </div>
      )}
    </>
  );
}
