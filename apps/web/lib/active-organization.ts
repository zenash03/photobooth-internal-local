import { resolveOrganizationForUser } from "@snap2snap/auth";
import { requireUser } from "@/lib/session";

export async function getVerifiedActiveOrganization() {
  const { user } = await requireUser();
  const context = await resolveOrganizationForUser(user.id);
  return {
    user,
    organization: context.organization,
    membership: context.membership,
  };
}
