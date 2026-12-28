"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { SaveDesignResult } from "./actions";

export function DesignListActions(props: {
  editHref: string;
  designsPath: string;
  archive: () => Promise<void>;
  duplicate: () => Promise<SaveDesignResult>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const link = "text-xs font-medium underline-offset-4 hover:underline disabled:opacity-50";
  return (
    <div className="mt-auto flex flex-wrap gap-3 pt-2">
      <a href={props.editHref} className={`${link} text-ink`}>
        Edit
      </a>
      <button
        type="button"
        disabled={pending}
        className={`${link} text-accent-600`}
        onClick={() =>
          start(async () => {
            const r = await props.duplicate();
            if (r.ok) router.push(`${props.designsPath}/${r.id}`);
            else setError(r.error);
          })
        }
      >
        Duplicate
      </button>
      <button
        type="button"
        disabled={pending}
        data-testid="delete-draft"
        className={`${link} text-bad`}
        onClick={() => {
          if (!window.confirm("Delete this draft? Frames already made from it stay.")) return;
          start(async () => {
            await props.archive();
            router.refresh();
          });
        }}
      >
        Delete
      </button>
      {error ? <span className="w-full text-xs text-bad">{error}</span> : null}
    </div>
  );
}
