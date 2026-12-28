import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, PageHeader } from "@/components/ui";
import { EventForm } from "@/features/events/EventForm";
import { eventFormOptions, eventForEdit } from "@/lib/server/event-pages";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Event" };
export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditEventPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role) || !UUID.test(id)) notFound();
  const [event, options] = await Promise.all([eventForEdit(ctx.tenant.id, id), eventFormOptions(ctx.tenant.id)]);
  if (!event) notFound();
  return (
    <>
      <PageHeader
        eyebrow="Bookings · Events"
        title={event.name}
        actions={<Badge tone={event.status === "live" ? "green" : event.status === "upcoming" ? "amber" : "zinc"}>{event.status === "live" ? "Live now" : event.status === "upcoming" ? "Upcoming" : "Ended"}</Badge>}
      />
      <EventForm slug={slug} eventId={event.id} initial={event.input} options={options} />
    </>
  );
}
