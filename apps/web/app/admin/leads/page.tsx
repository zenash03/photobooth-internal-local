import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma } from "@memori-abadi/database";
import { Badge, Button, Card, CardTitle, EmptyState, PageHeader, Table, Td, timeAgo } from "@/components/ui";
import { ApproveLead, ApprovedMessages } from "@/features/leads/ApproveLead";
import { setLeadStatus } from "@/features/leads/actions";
import { whatsappUrl } from "@/lib/partner-lead";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "New partners" };

export const instant = false;

const BOOTHS: Record<string, string> = { "0": "No booth yet", "1": "1 booth", "2-4": "2 to 4 booths", "5+": "5 or more booths" };

export default async function LeadsPage() {
  await requirePlatformAdmin();
  const db = getPrisma();
  const [open, answered] = await Promise.all([
    db.partnerLead.findMany({ where: { status: { in: ["NEW", "CONTACTED"] } }, orderBy: { createdAt: "asc" }, take: 200 }),
    db.partnerLead.findMany({
      where: { status: { in: ["APPROVED", "DECLINED"] } },
      orderBy: { decidedAt: "desc" },
      include: { organization: { select: { slug: true } } },
      take: 50,
    }),
  ]);
  return (
    <>
      <PageHeader title="New partners" description="People who asked for an account on the home page. Talk to them first, then approve to create their business and a trial license." />
      <ApprovedMessages>
        {open.length ? (
          <ul className="space-y-4">
            {open.map((lead) => (
              <li key={lead.id}>
                <Card data-testid={`lead-${lead.id}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="text-[1.3125rem] leading-snug break-words">{lead.businessName}</h2>
                    <span className="flex items-center gap-3 text-sm text-muted">
                      {lead.status === "CONTACTED" ? <Badge tone="blue">Contacted</Badge> : <Badge tone="amber">New</Badge>}
                      {timeAgo(lead.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm break-words text-muted">
                    {lead.name}, {lead.city}. {BOOTHS[lead.booths] ?? lead.booths}.
                  </p>
                  {lead.note ? <p className="mt-3 max-w-[70ch] text-sm leading-relaxed break-words whitespace-pre-line">{lead.note}</p> : null}
                  <p className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    <a href={whatsappUrl(lead.phone)} target="_blank" rel="noreferrer" className="num font-semibold text-brand-600 underline underline-offset-4">
                      WhatsApp +{lead.phone}
                    </a>
                    <a href={`mailto:${lead.email}`} className="break-all underline underline-offset-4">
                      {lead.email}
                    </a>
                  </p>
                  <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                    <ApproveLead leadId={lead.id} businessName={lead.businessName} />
                    <form action={setLeadStatus} className="flex flex-wrap gap-1">
                      <input type="hidden" name="leadId" value={lead.id} />
                      {lead.status === "NEW" ? (
                        <Button variant="ghost" name="status" value="CONTACTED">
                          Mark as contacted
                        </Button>
                      ) : null}
                      <Button variant="ghost" name="status" value="DECLINED">
                        Decline
                      </Button>
                    </form>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <Card>
            <EmptyState title="Nobody is waiting">New requests from the home page appear here.</EmptyState>
          </Card>
        )}

        {answered.length ? (
          <Card className="mt-6">
            <CardTitle>Answered</CardTitle>
            <Table head={["Business", "Contact", "City", "Answer", ""]}>
              {answered.map((lead) => (
                <tr key={lead.id}>
                  <Td className="font-medium">{lead.businessName}</Td>
                  <Td className="text-muted">
                    {lead.name}
                    <span className="num block text-xs">+{lead.phone}</span>
                  </Td>
                  <Td className="text-muted">{lead.city}</Td>
                  <Td className="whitespace-nowrap text-muted">
                    {lead.status === "APPROVED" ? "Approved" : "Declined"} {timeAgo(lead.decidedAt)}
                  </Td>
                  <Td className="text-right whitespace-nowrap">
                    {lead.organization ? (
                      <Link href={`/t/${lead.organization.slug}`} className="font-medium text-brand-600 underline-offset-4 hover:underline">
                        Open business
                      </Link>
                    ) : lead.status === "DECLINED" ? (
                      <form action={setLeadStatus}>
                        <input type="hidden" name="leadId" value={lead.id} />
                        <Button variant="ghost" name="status" value="NEW">
                          Open again
                        </Button>
                      </form>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </Table>
          </Card>
        ) : null}
      </ApprovedMessages>
    </>
  );
}
