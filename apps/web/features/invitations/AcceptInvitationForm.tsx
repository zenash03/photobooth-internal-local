"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import type { InvitationPublicView } from "@memori-abadi/auth";
import { Button, Field, FormError, inputClass } from "@/components/ui";
import { acceptInvitationAction, signOutToInvitation, type AcceptFormState } from "./actions";

const initial: AcceptFormState = { error: null, ok: null, values: {} };

const ROLE_LABEL: Record<InvitationPublicView["role"], string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  OPERATOR: "Operator",
  VIEWER: "Viewer",
};

export function AcceptInvitationForm({
  token,
  invitation,
  signedIn,
  sessionMatches,
  sessionEmail,
}: {
  token: string;
  invitation: InvitationPublicView;
  signedIn: boolean;
  sessionMatches: boolean;
  sessionEmail: string | null;
}) {
  const [state, action, pending] = useActionState(acceptInvitationAction, initial);
  const acceptPath = `/invitations/accept?token=${encodeURIComponent(token)}`;
  const loginHref = `/login?callbackUrl=${encodeURIComponent(acceptPath)}`;

  return (
    <div className="space-y-5">
      <div className="crop border border-ink bg-paper">
        <div className="flex items-center justify-between gap-3 border-b border-ink px-4 py-2">
          <span className="label text-ink">Invitation</span>
          <span className="label num">No. {invitation.id.slice(0, 8).toUpperCase()}</span>
        </div>
        <div className="px-4 pt-4 pb-3">
          <p className="text-xs text-muted">You are invited to join</p>
          <p className="mt-1 font-display text-2xl leading-tight text-ink">{invitation.organizationName}</p>
          <dl className="mt-4 text-sm">
            <InviteRow term="Role">{ROLE_LABEL[invitation.role]}</InviteRow>
            <InviteRow term="For">
              <span className="font-mono text-[0.8125rem] break-all">{invitation.email}</span>
            </InviteRow>
            <InviteRow term="Valid until">
              <span className="num text-[0.8125rem]">{new Date(invitation.expiresAt).toLocaleString()}</span>
            </InviteRow>
          </dl>
        </div>
      </div>

      <FormError message={state.error} />

      {signedIn && !sessionMatches ? (
        <div className="space-y-3 text-sm text-muted">
          <p>
            You are signed in as <span className="font-medium text-ink">{sessionEmail}</span>, but this
            invitation is for <span className="font-medium text-ink">{invitation.email}</span>.
          </p>
          <p>Sign out, then sign in with the invited email, or open the link in a private window.</p>
          <form action={signOutToInvitation}>
            <input type="hidden" name="token" value={token} />
            <Button type="submit" variant="secondary" className="w-full py-2.5">
              Sign out and continue
            </Button>
          </form>
        </div>
      ) : null}

      {signedIn && sessionMatches ? (
        <form action={action} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm text-muted">
            Signed in as {sessionEmail}. Accept to join {invitation.organizationName}.
          </p>
          <Button type="submit" disabled={pending} className="w-full py-2.5">
            {pending ? "Joining…" : "Accept invitation"}
          </Button>
        </form>
      ) : null}

      {!signedIn ? (
        <form action={action} className="space-y-4">
          <input type="hidden" name="token" value={token} />
          <p className="text-sm text-muted">
            Create a password for <span className="font-medium text-ink">{invitation.email}</span> to
            activate your account. If you already have an account,{" "}
            <Link href={loginHref} className="font-medium text-accent underline underline-offset-4 hover:text-ink">
              sign in first
            </Link>
            .
          </p>
          <Field label="Display name (optional)">
            <input name="name" className={inputClass} defaultValue={state.values["name"]} autoComplete="name" />
          </Field>
          <Field label="Password">
            <input
              name="password"
              type="password"
              required
              minLength={8}
              className={inputClass}
              autoComplete="new-password"
            />
          </Field>
          <Button type="submit" disabled={pending} className="w-full py-2.5">
            {pending ? "Creating account…" : "Create account and join"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function InviteRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 py-1">
      <dt className="label shrink-0">{term}</dt>
      <span aria-hidden className="mb-1 min-w-4 flex-1 border-b border-dotted border-line-strong" />
      <dd className="min-w-0 text-right text-ink">{children}</dd>
    </div>
  );
}
