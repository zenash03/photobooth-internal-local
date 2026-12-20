import type { License } from "@memori-abadi/database";
import { Badge, formatDate } from "@/components/ui";
import { onlineStatus } from "@/lib/server/device-status";
import { licenseState } from "@/lib/server/licenses";

export function LicenseStatusBadge({ license }: { license: Pick<License, "type" | "expiresAt" | "enabled" | "disabledReason"> }) {
  const state = licenseState(license);
  if (state.status === "disabled") return <Badge tone="red">Off</Badge>;
  if (state.status === "expired") return <Badge tone="amber">Expired</Badge>;
  return <Badge tone="green">Active</Badge>;
}

export function LicenseTerm({ license }: { license: Pick<License, "type" | "expiresAt"> }) {
  if (license.type === "LIFETIME") return <span>Lifetime</span>;
  return <span>Until {formatDate(license.expiresAt)}</span>;
}

export function OnlineBadge({ lastSeenAt }: { lastSeenAt: Date | null }) {
  const status = onlineStatus(lastSeenAt);
  if (status === "online") return <Badge tone="green">Online</Badge>;
  if (status === "offline") return <Badge tone="red">Offline</Badge>;
  return <Badge>Never connected</Badge>;
}
