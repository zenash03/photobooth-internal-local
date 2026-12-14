"use client";

import { useActionState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import { updatePhotoboxDetails, type DetailsState } from "./actions";

export function PhotoboxDetailsForm({ slug, id, name, location }: { slug: string; id: string; name: string; location: string | null }) {
  const [state, action, pending] = useActionState<DetailsState, FormData>(updatePhotoboxDetails.bind(null, slug, id), { error: null, ok: null });
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Field label="Name">
        <input name="name" required maxLength={100} defaultValue={name} className={inputClass} />
      </Field>
      <Field label="Location">
        <input name="location" maxLength={120} defaultValue={location ?? ""} placeholder="e.g. Grand Indonesia, 3rd floor" className={inputClass} />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      <div className="sm:col-span-3">
        <FormError message={state.error} />
        <FormSuccess message={state.ok} />
      </div>
    </form>
  );
}
