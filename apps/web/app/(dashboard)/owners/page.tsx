import Link from "next/link";
import { getDb } from "@snap2snap/database";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Table, Td, formatDate } from "@/components/ui";
import { CreateOwnerForm } from "@/features/owners/CreateOwnerForm";
import { requireAdmin } from "@/lib/server/auth";

export default async function OwnersPage() {
  await requireAdmin();
  const orgs = await getDb().organization.findMany({
    include: {
      users: { where: { role: "OWNER" }, select: { email: true, name: true }, take: 1 },
      _count: { select: { licenses: true, devices: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <>
      <PageHeader title="Owners" description="Photobooth businesses (B2B customers) and their sign-in accounts." />
      <Card className="mb-6">
        <CardTitle>Add an owner</CardTitle>
        <CreateOwnerForm />
      </Card>
      <Card>
        {orgs.length === 0 ? (
          <EmptyState>No owners yet.</EmptyState>
        ) : (
          <Table head={["Business", "Owner", "Midtrans", "Licenses", "Booths", "Since"]}>
            {orgs.map((o) => (
              <tr key={o.id}>
                <Td>
                  <Link href={`/owners/${o.id}`} className="font-medium text-zinc-900 hover:underline">
                    {o.name}
                  </Link>
                </Td>
                <Td>
                  {o.users[0] ? (
                    <>
                      {o.users[0].name}
                      <span className="block text-xs text-zinc-500">{o.users[0].email}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td>{o.paymentMode === "OWN" ? <Badge>Own account</Badge> : <Badge tone="blue">Central</Badge>}</Td>
                <Td>{o._count.licenses}</Td>
                <Td>{o._count.devices}</Td>
                <Td>{formatDate(o.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
