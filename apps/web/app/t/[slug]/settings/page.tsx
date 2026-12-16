import type { Metadata } from "next";
import { getPrisma } from "@snap2snap/database";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Table, Td, inputClass } from "@/components/ui";
import { updateMember } from "@/features/settings/actions";
import { AddMemberForm, BusinessForm, PaymentSettingsForm } from "@/features/settings/SettingsForms";
import { canManage, requireTenant, roleLabel } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Settings" };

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
  const [org, members] = await Promise.all([
    db.organization.findUniqueOrThrow({ where: { id: ctx.tenant.id } }),
    db.organizationMember.findMany({
      where: { organizationId: ctx.tenant.id },
      include: { user: { select: { id: true, email: true, name: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const ownerPowers = ctx.role === "OWNER" || ctx.role === "PLATFORM";
  const owners = members.filter((m) => m.role === "OWNER").length;
  const update = updateMember.bind(null, slug);

  return (
    <>
      <PageHeader title="Settings" description={`Business details, Midtrans payments and who can access ${org.name}.`} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardTitle>Business</CardTitle>
          <BusinessForm slug={slug} name={org.name} contactPhone={org.contactPhone} />
          <p className="mt-4 text-xs text-muted">
            Web address: <span className="font-mono">/t/{org.slug}</span>
          </p>
        </Card>
        <Card>
          <CardTitle>Midtrans payments (QRIS)</CardTitle>
          <PaymentSettingsForm
            slug={slug}
            org={{ paymentMode: org.paymentMode, midtransEnvironment: org.midtransEnvironment, midtransServerKeyHint: org.midtransServerKeyHint }}
            canChangeMode={ctx.viewer.isPlatformAdmin}
          />
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle>People ({members.length})</CardTitle>
        <Table head={["Name", "Email", "Role", ""]}>
          {members.map((m) => {
            const isLastOwner = m.role === "OWNER" && owners <= 1;
            const locked = isLastOwner || (m.role === "OWNER" && !ownerPowers);
            return (
              <tr key={m.id}>
                <Td className="font-medium">
                  {m.user.name ?? "—"}
                  {m.user.id === ctx.viewer.id ? <span className="ml-2 text-xs text-muted">(you)</span> : null}
                </Td>
                <Td>{m.user.email}</Td>
                <Td>
                  {locked ? (
                    <Badge tone={m.role === "OWNER" ? "brand" : "zinc"}>{roleLabel(m.role)}</Badge>
                  ) : (
                    <form action={update} className="flex items-center gap-2">
                      <input type="hidden" name="userId" value={m.user.id} />
                      <input type="hidden" name="op" value="role" />
                      <select name="role" defaultValue={m.role} aria-label={`Role of ${m.user.email}`} className={`${inputClass} w-36 py-1.5`}>
                        {ownerPowers ? <option value="OWNER">Owner</option> : null}
                        <option value="ADMIN">Admin</option>
                        <option value="OPERATOR">Operator</option>
                        <option value="VIEWER">Viewer</option>
                      </select>
                      <button type="submit" className="text-xs font-semibold text-brand-600 hover:underline">Change</button>
                    </form>
                  )}
                </Td>
                <Td className="text-right">
                  {locked ? (
                    isLastOwner ? <span className="text-xs text-muted">Last owner</span> : null
                  ) : (
                    <form action={update}>
                      <input type="hidden" name="userId" value={m.user.id} />
                      <input type="hidden" name="op" value="remove" />
                      <button type="submit" className="text-xs font-semibold text-bad hover:underline">Remove</button>
                    </form>
                  )}
                </Td>
              </tr>
            );
          })}
        </Table>
        <div className="mt-6 border-t border-line pt-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">Add a person</h3>
          <AddMemberForm slug={slug} canAddOwner={ownerPowers} />
          <dl className="mt-4 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-2">
            {ROLE_HELP.map(([r, d]) => (
              <div key={r}>
                <dt className="inline font-semibold text-ink">{r}: </dt>
                <dd className="inline">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>
    </>
  );
}
