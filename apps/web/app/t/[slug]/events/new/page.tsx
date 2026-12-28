import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { EventForm } from "@/features/events/EventForm";
import { eventFormOptions, newEventInput } from "@/lib/server/event-pages";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "New event" };
export const instant = false;

export default async function NewEventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) notFound();
  const options = await eventFormOptions(ctx.tenant.id);
  return (
    <>
      <PageHeader eyebrow="Bookings · Events" title="New event" description="A wedding, a party or a company event: choose when, which photoboxes, and what they show." />
      <EventForm slug={slug} eventId={null} initial={newEventInput()} options={options} />
    </>
  );
}
