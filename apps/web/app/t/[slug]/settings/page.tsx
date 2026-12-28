import type { Metadata } from "next";
import { getPrisma } from "@memori-abadi/database";
import { Signal, SpecRow } from "@/components/photobox";
import { Card, CardTitle, EmptyState, PageHeader, Table, Td } from "@/components/ui";
import { InviteMemberForm } from "@/features/invitations/InviteMemberForm";
import { loadPendingInvitations } from "@/features/invitations/actions";
import { PendingInvitations } from "@/features/invitations/PendingInvitations";
import {
  AddMemberForm,
  BusinessForm,
  MemberRoleForm,
  PaymentSettingsForm,
  RemoveMemberForm,
} from "@/features/settings/SettingsForms";
import { canManage, requireTenant, roleLabel } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

const ROLE_HELP = [
  ["Owner", "Everything, including adding other owners."],
  ["Admin", "Settings, Midtrans, people and license requests."],
  ["Operator", "Sees monitoring, revenue and logs. For booth crew."],
  ["Viewer", "Read-only."],
] as const;

export default async function SettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) {
    return (
      <>
        <PageHeader title="Settings" />
        <Card>
          <EmptyState title="Owners and admins only">Ask an owner of {ctx.tenant.name} if something here needs changing.</EmptyState>
        </Card>
      </>
    );
  }
  const db = getPrisma();
  const [org, members, pendingInvites] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: ctx.tenant.id } }),
    db.organizationMember.findMany({
      where: { organizationId: ctx.tenant.id },
      include: { user: { select: { id: true, email: true, name: true } } },
      orderBy: { createdAt: "asc" },
    }),
    loadPendingInvitations(slug),
  ]);
  const ownerPowers = ctx.role === "OWNER" || ctx.role === "PLATFORM";
  const owners = members.filter((m) => m.role === "OWNER").length;

  return (
    <>
      <PageHeader eyebrow="Settings · owners and admins" title="Settings" description={`Business details, Midtrans payments and who can access ${org.name}.`} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardTitle>Business</CardTitle>
          <BusinessForm slug={slug} name={org.name} contactPhone={org.contactPhone} />
          <dl className="mt-5 border-t border-line pt-3">
            <SpecRow label="Web address">
              <span className="font-mono text-xs">/t/{org.slug}</span>
            </SpecRow>
          </dl>
        </Card>
        <Card>
          <CardTitle>Midtrans payments (QRIS)</CardTitle>
          <PaymentSettingsForm
            slug={slug}
            org={{
              paymentMode: org.paymentMode,
              midtransEnvironment: org.midtransEnvironment,
              midtransServerKeyHint: org.midtransServerKeyHint,
              midtransSignatureSecretHint: org.midtransSignatureSecretHint,
              midtransPrevSignatureSecretExpiresAt: org.midtransPrevSignatureSecretExpiresAt?.toISOString() ?? null,
            }}
            canChangeMode={ctx.viewer.isPlatformAdmin}
          />
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle action={<span className="num text-xs text-muted">{members.length} with access</span>}>People</CardTitle>
        <Table head={["Name", "Email", "Role", ""]}>
          {members.map((m) => {
            const isLastOwner = m.role === "OWNER" && owners <= 1;
            const locked = isLastOwner || (m.role === "OWNER" && !ownerPowers);
            return (
              <tr key={m.id}>
                <Td className="font-medium">
                  {m.user.name ?? "—"}
                  {m.user.id === ctx.viewer.id ? <span className="label ml-2">you</span> : null}
                </Td>
                <Td className="font-mono text-xs">{m.user.email}</Td>
                <Td>
                  {locked ? (
                    <Signal tone={m.role === "OWNER" ? "ink" : "off"}>{roleLabel(m.role)}</Signal>
                  ) : (
                    <MemberRoleForm slug={slug} userId={m.user.id} email={m.user.email} role={m.role} canGrantOwner={ownerPowers} />
                  )}
                </Td>
                <Td className="text-right">
                  {locked ? (
                    isLastOwner ? <span className="label">Last owner</span> : null
                  ) : (
                    <RemoveMemberForm slug={slug} userId={m.user.id} email={m.user.email} />
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="label mb-2 text-ink">Invite a member</h3>
          <p className="mb-3 text-xs text-muted">
            Makes a private link you copy and send yourself (WhatsApp, chat or email). No email is sent for you.
          </p>
          <InviteMemberForm slug={slug} canInviteOwner={ownerPowers} />
          <PendingInvitations slug={slug} invitations={pendingInvites} />
          <dl className="mt-5 grid border-t border-line text-xs sm:grid-cols-2 sm:gap-x-8">
            {ROLE_HELP.map(([r, d]) => (
              <div key={r} className="flex gap-3 border-b border-line py-2">
                <dt className="label w-20 shrink-0 text-ink">{r}</dt>
                <dd className="text-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="label mb-2 text-ink">Add an existing account</h3>
          <p className="mb-3 text-xs text-muted">
            For someone who already has a MemoriAbadi login. Prefer invite links for new employees.
          </p>
          <AddMemberForm slug={slug} canAddOwner={ownerPowers} />
        </div>
      </Card>
    </>
  );
}
