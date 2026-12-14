import Link from "next/link";
import { getDb } from "@snap2snap/database";
import { LicenseStatusBadge, LicenseTerm } from "@/components/status";
import { Card, CardTitle, EmptyState, PageHeader, Table, Td, formatDate } from "@/components/ui";
import { CreateLicenseForm } from "@/features/licenses/CreateLicenseForm";
import { orgScope, requireUser } from "@/lib/server/auth";

export default async function LicensesPage() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const db = getDb();
  const [licenses, owners] = await Promise.all([
    db.license.findMany({
      where: orgScope(user),
      include: { organization: { select: { name: true } }, device: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    isAdmin ? db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);

  return (
    <>
      <PageHeader
        title="Licenses"
        description={isAdmin ? "Generate keys for booth PCs, set their duration, and turn them on or off." : "License keys for your booths."}
      />
      {isAdmin ? (
        <Card className="mb-6">
          <CardTitle>Generate a license key</CardTitle>
          <CreateLicenseForm owners={owners} />
        </Card>
      ) : null}
      <Card>
        {licenses.length === 0 ? (
          <EmptyState>No licenses yet.</EmptyState>
        ) : (
          <Table head={["Name", ...(isAdmin ? ["Owner"] : []), "Key", "Duration", "Status", "Booth PC", "Created"]}>
            {licenses.map((l) => (
              <tr key={l.id} className="hover:bg-zinc-50">
                <Td>
                  <Link href={`/licenses/${l.id}`} className="font-medium text-zinc-900 hover:underline">
                    {l.label}
                  </Link>
                </Td>
                {isAdmin ? <Td>{l.organization.name}</Td> : null}
                <Td className="font-mono text-xs">S2S-…-{l.keyHint}</Td>
                <Td>
                  <LicenseTerm license={l} />
                </Td>
                <Td>
                  <LicenseStatusBadge license={l} />
                </Td>
                <Td>{l.device ? l.device.name : <span className="text-zinc-400">Not activated</span>}</Td>
                <Td>{formatDate(l.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
