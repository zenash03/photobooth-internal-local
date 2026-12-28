"use server";

import { revalidatePath } from "next/cache";
import { MAX_EVENT_FRAMES, MAX_EVENT_NAME_LENGTH, parseEventTimes } from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import { audit } from "@/lib/server/audit";
import { framesAvailableTo } from "@/lib/server/frames";
import { canManage, requireTenant, type TenantContext } from "@/lib/server/tenant";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_EVENTS = 200;

export type EventInput = {
  name: string;
  /** datetime-local values, WIB. */
  startsAt: string;
  endsAt: string;
  /** Empty = every photobox. */
  photoboxIds: string[];
  /** In the order booths should show them. */
  frameIds: string[];
  boothThemeId: string | null;
};

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function manager(slug: string): Promise<TenantContext | null> {
  const ctx = await requireTenant(slug);
  return canManage(ctx.role) ? ctx : null;
}

const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && UUID.test(x)))] : []);

/** Check the form and that every photobox, frame and look belongs to (or is usable by) this business. */
async function check(ctx: TenantContext, input: EventInput) {
  const name = String(input.name ?? "").trim();
  if (!name) return { ok: false as const, error: "Give the event a name." };
  if (name.length > MAX_EVENT_NAME_LENGTH) return { ok: false as const, error: `The name is too long (max ${MAX_EVENT_NAME_LENGTH}).` };
  const times = parseEventTimes(String(input.startsAt ?? ""), String(input.endsAt ?? ""));
  if (!times.ok) return times;
  const db = getPrisma();
  const wantBoxes = ids(input.photoboxIds);
  const wantFrames = ids(input.frameIds);
  if (wantFrames.length > MAX_EVENT_FRAMES) return { ok: false as const, error: `An event can have at most ${MAX_EVENT_FRAMES} frames.` };
  const [boxes, frames, look] = await Promise.all([
    wantBoxes.length ? db.photobox.findMany({ where: { id: { in: wantBoxes }, organizationId: ctx.tenant.id }, select: { id: true } }) : [],
    wantFrames.length ? db.frame.findMany({ where: { AND: [{ id: { in: wantFrames } }, framesAvailableTo(ctx.tenant.id)] }, select: { id: true } }) : [],
    input.boothThemeId && UUID.test(input.boothThemeId)
      ? db.boothTheme.findFirst({ where: { id: input.boothThemeId, organizationId: ctx.tenant.id }, select: { id: true } })
      : null,
  ]);
  if (boxes.length !== wantBoxes.length) return { ok: false as const, error: "A chosen photobox no longer exists. Reload the page." };
  if (frames.length !== wantFrames.length) return { ok: false as const, error: "A chosen frame was deleted. Reload the page." };
  if (input.boothThemeId && !look) return { ok: false as const, error: "The chosen look was deleted. Choose another one." };
  if (!wantFrames.length && !look) return { ok: false as const, error: "Choose at least one frame or a look for the event." };
  return {
    ok: true as const,
    data: { name, startsAt: times.startsAt, endsAt: times.endsAt, photoboxIds: wantBoxes, boothThemeId: look?.id ?? null },
    frameIds: wantFrames,
  };
}

export async function createEvent(slug: string, input: EventInput): Promise<Result<{ id: string }>> {
  const ctx = await manager(slug);
  if (!ctx) return { ok: false, error: "Only owners and admins can manage events." };
  const c = await check(ctx, input);
  if (!c.ok) return c;
  const db = getPrisma();
  if ((await db.event.count({ where: { organizationId: ctx.tenant.id } })) >= MAX_EVENTS) {
    return { ok: false, error: `A business can keep at most ${MAX_EVENTS} events. Delete old ones first.` };
  }
  const row = await db.event.create({
    data: {
      ...c.data,
      organizationId: ctx.tenant.id,
      createdById: ctx.viewer.id,
      frames: { create: c.frameIds.map((frameId, position) => ({ frameId, position })) },
    },
    select: { id: true },
  });
  await audit(ctx.viewer, { action: "event.create", targetType: "Event", targetId: row.id, organizationId: ctx.tenant.id, details: { name: c.data.name } });
  revalidatePath(`/t/${slug}`, "layout");
  return { ok: true, id: row.id };
}

export async function saveEvent(slug: string, id: string, input: EventInput): Promise<Result> {
  const ctx = await manager(slug);
  if (!ctx) return { ok: false, error: "Only owners and admins can manage events." };
  if (!UUID.test(id)) return { ok: false, error: "Event not found." };
  const c = await check(ctx, input);
  if (!c.ok) return c;
  const done = await getPrisma().$transaction(async (tx) => {
    const { count } = await tx.event.updateMany({ where: { id, organizationId: ctx.tenant.id }, data: c.data });
    if (!count) return false;
    await tx.eventFrame.deleteMany({ where: { eventId: id } });
    if (c.frameIds.length) await tx.eventFrame.createMany({ data: c.frameIds.map((frameId, position) => ({ eventId: id, frameId, position })) });
    return true;
  });
  if (!done) return { ok: false, error: "Event not found." };
  await audit(ctx.viewer, { action: "event.update", targetType: "Event", targetId: id, organizationId: ctx.tenant.id, details: { name: c.data.name } });
  revalidatePath(`/t/${slug}`, "layout");
  return { ok: true };
}

/** Deleting an event also gives its frames back to everyday use (if no other event uses them). */
export async function deleteEvent(slug: string, id: string): Promise<Result> {
  const ctx = await manager(slug);
  if (!ctx) return { ok: false, error: "Only owners and admins can manage events." };
  if (!UUID.test(id)) return { ok: false, error: "Event not found." };
  const { count } = await getPrisma().event.deleteMany({ where: { id, organizationId: ctx.tenant.id } });
  if (!count) return { ok: false, error: "Event not found." };
  await audit(ctx.viewer, { action: "event.delete", targetType: "Event", targetId: id, organizationId: ctx.tenant.id, details: {} });
  revalidatePath(`/t/${slug}`, "layout");
  return { ok: true };
}
