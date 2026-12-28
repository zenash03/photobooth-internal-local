import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { auth } from "@/auth";
import { AuthShell } from "@/components/auth/AuthShell";
import { peekInvitation } from "@/features/invitations/actions";
import { AcceptInvitationForm } from "@/features/invitations/AcceptInvitationForm";

export const metadata: Metadata = {
  title: "Accept invitation",
  robots: { index: false, follow: false },
};

export const instant = false;

type PageProps = { searchParams: Promise<{ token?: string }> };

export default function AcceptInvitationPage({ searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <AuthShell eyebrow="Sheet 03 · Invitation" title="Join your team" subtitle="Checking your invitation…">
          <p className="text-sm text-muted">Please wait…</p>
        </AuthShell>
      }
    >
      <AcceptBody searchParams={searchParams} />
    </Suspense>
  );
}

async function AcceptBody({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token.trim() : "";
  if (!token) {
    return (
      <AuthShell eyebrow="Sheet 03 · Invitation" title="Invitation not found" subtitle="This link is incomplete.">
        <p className="text-sm text-muted">Ask your administrator for a fresh invitation link.</p>
      </AuthShell>
    );
  }

  const peeked = await peekInvitation(token);
  if (!peeked.ok) {
    return (
      <AuthShell eyebrow="Sheet 03 · Invitation" title="Invitation unavailable" subtitle={peeked.error}>
        <p className="text-sm text-muted">Ask your administrator to send a new invitation link.</p>
      </AuthShell>
    );
  }

  const session = await auth();
  const sessionEmail = session?.user?.email?.toLowerCase() ?? null;
  const matches =
    Boolean(sessionEmail) && sessionEmail === peeked.invitation.email.toLowerCase();

  return (
    <AuthShell
      eyebrow="Sheet 03 · Invitation"
      title="Join your team"
      subtitle={`Activate access to ${peeked.invitation.organizationName}.`}
    >
      <AcceptInvitationForm
        token={token}
        invitation={peeked.invitation}
        signedIn={Boolean(session?.user?.id)}
        sessionMatches={matches}
        sessionEmail={sessionEmail}
      />
    </AuthShell>
  );
}
