"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteLook, duplicateLook, setDefaultLook } from "./actions";

export function LookListActions({ slug, id, isDefault, canDelete }: { slug: string; id: string; isDefault: boolean; canDelete: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<{ ok: boolean; error?: string; id?: string }>, then?: (r: { id?: string }) => void) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return setError(r.error ?? "Something went wrong.");
    if (then) then(r);
    else router.refresh();
  };
  const cls = "text-xs font-medium text-ink underline-offset-4 hover:underline disabled:opacity-40";
  return (
    <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-dashed border-line pt-3">
      {!isDefault ? (
        <button type="button" disabled={busy} className={cls} onClick={() => run(() => setDefaultLook(slug, id))} data-testid="look-make-default">
          Make default
        </button>
      ) : null}
      <button type="button" disabled={busy} className={cls} onClick={() => run(() => duplicateLook(slug, id), (r) => router.push(`/t/${slug}/booth-look/${r.id}`))}>
        Duplicate
      </button>
      {canDelete ? (
        <button
          type="button"
          disabled={busy}
          className={`${cls} text-bad`}
          onClick={() => {
            if (window.confirm("Delete this look? Photoboxes using it go back to the default look.")) void run(() => deleteLook(slug, id));
          }}
        >
          Delete
        </button>
      ) : null}
      {error ? <span className="text-xs text-bad">{error}</span> : null}
    </div>
  );
}
