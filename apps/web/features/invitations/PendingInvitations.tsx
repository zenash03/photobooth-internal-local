"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, Button } from "@/components/ui";
import { regenerateInvitationAction, revokeInvitationAction, type InviteFormState } from "./actions";
import { CopyInviteLink } from "./CopyInviteLink";

type PendingRow = {
  id: string;
  email: string;
  role: "OWNER" | "ADMIN" | "OPERATOR" | "VIEWER";
  expiresAt: Date | string;
  invitedBy: { email: string; name: string | null };
};

const ROLE_LABEL: Record<PendingRow["role"], string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  OPERATOR: "Operator",
  VIEWER: "Viewer",
};

export function PendingInvitations({ slug, invitations }: { slug: string; invitations: PendingRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [flash, setFlash] = useState<InviteFormState | null>(null);

  if (invitations.length === 0 && !flash?.invitationUrl) {
    return <p className="mt-3 text-xs text-muted">No pending invitations.</p>;
  }

  return (
    <div className="mt-5 space-y-3">
      <h4 className="text-sm font-semibold text-ink">Pending invitations</h4>
      {flash?.invitationUrl ? (
        <CopyInviteLink
          invitationUrl={flash.invitationUrl}
          {...(flash.expiresAt !== undefined ? { expiresAt: flash.expiresAt } : {})}
        />
      ) : null}
      {flash?.ok && !flash.invitationUrl ? <p className="text-xs text-ok">{flash.ok}</p> : null}
      {flash?.error ? <p className="text-xs text-bad">{flash.error}</p> : null}
      <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
        {invitations.map((inv) => (
          <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{inv.email}</p>
              <p className="text-xs text-muted">
                <Badge tone="zinc">{ROLE_LABEL[inv.role]}</Badge>
                <span className="ml-2">
                  Expires {new Date(inv.expiresAt).toLocaleString()}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                className="px-3 py-1.5 text-xs"
                onClick={() => {
                  start(async () => {
                    const result = await regenerateInvitationAction(slug, inv.id);
                    setFlash(result);
                    router.refresh();
                  });
                }}
              >
                New link
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                className="px-3 py-1.5 text-xs text-bad"
                onClick={() => {
                  start(async () => {
                    const result = await revokeInvitationAction(slug, inv.id);
                    setFlash(result);
                    router.refresh();
                  });
                }}
              >
                Revoke
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">
        “New link” invalidates the previous token. The raw link is only shown when you create or regenerate
        it — it cannot be recovered from history.
      </p>
    </div>
  );
}
