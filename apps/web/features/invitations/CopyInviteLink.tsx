"use client";

import { useId, useState } from "react";
import { Button, inputClass } from "@/components/ui";

export function CopyInviteLink({
  invitationUrl,
  expiresAt,
}: {
  invitationUrl: string;
  expiresAt?: string | null;
}) {
  const fieldId = useId();
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(invitationUrl);
        setStatus("copied");
        return;
      }
      throw new Error("clipboard unavailable");
    } catch {
      try {
        const el = document.getElementById(fieldId) as HTMLInputElement | null;
        el?.focus();
        el?.select();
        const ok = document.execCommand("copy");
        setStatus(ok ? "copied" : "failed");
      } catch {
        setStatus("failed");
      }
    }
  };

  return (
    <div className="mt-4 space-y-3 rounded-[var(--radius-card)] border border-brand/25 bg-brand-50/60 p-4">
      <div>
        <p className="text-sm font-semibold text-ink">Invitation link</p>
        <p className="mt-1 text-xs text-muted">
          Copy and share this link (WhatsApp, chat, email). Anyone with the link can open it, but only{" "}
          <span className="font-medium text-ink">the invited email</span> can accept.
          {expiresAt ? (
            <>
              {" "}
              Expires {new Date(expiresAt).toLocaleString()}.
            </>
          ) : (
            " Expires in 72 hours."
          )}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <input
          id={fieldId}
          readOnly
          value={invitationUrl}
          className={`${inputClass} font-mono text-xs`}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Invitation URL"
        />
        <Button type="button" onClick={() => void copy()} className="shrink-0">
          {status === "copied" ? "Copied" : "Copy link"}
        </Button>
      </div>
      {status === "failed" ? (
        <p className="text-xs text-bad">
          Clipboard access failed. Select the URL above and copy it manually.
        </p>
      ) : null}
      {status === "copied" ? (
        <p className="text-xs text-ok">Link copied. Share it with the employee now.</p>
      ) : null}
    </div>
  );
}
