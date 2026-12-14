import { redirect } from "next/navigation";
import { getDb } from "@snap2snap/database";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { PaymentSettingsForm } from "@/features/payments/PaymentSettingsForm";
import { requireUser } from "@/lib/server/auth";

export default async function SettingsPage() {
  const user = await requireUser();
  if (!user.organizationId) redirect("/owners"); // admins edit each owner's settings on the owner page
  const org = await getDb().organization.findUniqueOrThrow({ where: { id: user.organizationId } });
  return (
    <>
      <PageHeader title="Settings" description={org.name} />
      <Card className="max-w-2xl">
        <CardTitle>Midtrans payments</CardTitle>
        <PaymentSettingsForm
          org={{ id: org.id, paymentMode: org.paymentMode, midtransEnvironment: org.midtransEnvironment, midtransServerKeyHint: org.midtransServerKeyHint }}
          canChangeMode={false}
        />
      </Card>
    </>
  );
}
