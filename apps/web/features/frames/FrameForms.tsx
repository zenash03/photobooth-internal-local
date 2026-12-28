"use client";

import { useActionState, useState } from "react";
import { Button, FormError, FormSuccess } from "@/components/ui";
import { setFrameUse, type UseState } from "./actions";

/** On/off and which photoboxes, for one frame (own or from Snap2Snap). */
export function FrameUseForm({
  slug,
  frameId,
  enabled,
  photoboxIds,
  photoboxes,
}: {
  slug: string;
  frameId: string;
  enabled: boolean;
  photoboxIds: string[];
  photoboxes: Array<{ id: string; name: string }>;
}) {
  const [state, action, pending] = useActionState<UseState, FormData>(setFrameUse.bind(null, slug, frameId), { error: null, ok: null });
  const [target, setTarget] = useState<"all" | "some">(photoboxIds.length ? "some" : "all");
  return (
    <form action={action} className="grid gap-2 text-sm">
      <label className="flex items-center gap-2 font-medium text-ink">
        <input type="checkbox" name="enabled" defaultChecked={enabled} className="accent-ink" />
        Show on photoboxes
      </label>
      <label className="flex items-center gap-2">
        <input type="radio" name="target" value="all" checked={target === "all"} onChange={() => setTarget("all")} className="accent-ink" />
        All photoboxes
      </label>
      <label className="flex items-center gap-2">
        <input type="radio" name="target" value="some" checked={target === "some"} onChange={() => setTarget("some")} className="accent-ink" />
        Only these
      </label>
      {target === "some" ? (
        <div className="ml-6 grid gap-1">
          {photoboxes.length ? (
            photoboxes.map((b) => (
              <label key={b.id} className="flex items-center gap-2">
                <input type="checkbox" name="photoboxId" value={b.id} defaultChecked={photoboxIds.includes(b.id)} className="accent-ink" />
                {b.name}
              </label>
            ))
          ) : (
            <p className="text-muted">No photoboxes yet.</p>
          )}
        </div>
      ) : null}
      <Button type="submit" variant="secondary" disabled={pending} className="mt-1 min-h-8 w-fit px-3 py-1 text-xs">
        {pending ? "Saving…" : "Save"}
      </Button>
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
    </form>
  );
}

/** Asks first: archiving removes the frame from every booth at the next sync. */
export function ArchiveFrameButton({ action, name }: { action: () => Promise<void>; name: string }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Remove “${name}” from every photobox? Past prints keep their history.`)) e.preventDefault();
      }}
    >
      <button type="submit" className="text-xs font-medium text-bad underline-offset-4 hover:underline">
        Remove
      </button>
    </form>
  );
}
