import type { License } from "@memori-abadi/database";
import { Signal } from "@/components/photobox";
import { formatDate } from "@/components/ui";
import { onlineStatus } from "@/lib/server/device-status";
import { licenseState } from "@/lib/server/licenses";

export function LicenseStatusBadge({ license }: { license: Pick<License, "type" | "expiresAt" | "enabled" | "disabledReason"> }) {
  const state = licenseState(license);
  if (state.status === "disabled") return <Signal tone="bad">Off</Signal>;
  if (state.status === "expired") return <Signal tone="warn">Expired</Signal>;
  return <Signal tone="ok">Active</Signal>;
}

export function LicenseTerm({ license }: { license: Pick<License, "type" | "expiresAt"> }) {
  if (license.type === "LIFETIME") return <span>Lifetime</span>;
  return <span>Until {formatDate(license.expiresAt)}</span>;
}

export function OnlineBadge({ lastSeenAt }: { lastSeenAt: Date | null }) {
  const status = onlineStatus(lastSeenAt);
  if (status === "online") return <Signal tone="ok">Online</Signal>;
  if (status === "offline") return <Signal tone="bad">Offline</Signal>;
  return <Signal tone="off">Never connected</Signal>;
}
