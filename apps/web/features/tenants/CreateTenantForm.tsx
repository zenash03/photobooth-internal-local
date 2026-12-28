"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormError, inputClass } from "@/components/ui";
import { createTenant, type CreateTenantState } from "./actions";
import { slugify } from "./slug";

export function CreateTenantForm() {
  const [state, action, pending] = useActionState<CreateTenantState, FormData>(createTenant, { error: null, values: {} });
  const [name, setName] = useState(state.values.name ?? "");
  const [slug, setSlug] = useState(state.values.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(state.values.slug));
  const shownSlug = slugEdited ? slug : slugify(name);
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormError message={state.error} />
      <Field label="Business name" hint="As your team and customers know it, e.g. “Kilat Foto”.">
        <input name="name" required maxLength={80} className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Web address" hint={<>Pages live at <span className="font-mono">/t/{shownSlug || "your-business"}</span></>}>
        <div className="flex items-stretch bg-paper ring-1 ring-line-strong ring-inset focus-within:ring-2 focus-within:ring-ink">
          <span className="flex items-center border-r border-line bg-cream px-3 font-mono text-sm text-muted">/t/</span>
          <input
            name="slug"
            className="block w-full border-0 bg-transparent px-3 py-2 font-mono text-sm text-ink focus:outline-none"
            value={shownSlug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value.toLowerCase());
            }}
            maxLength={40}
          />
        </div>
      </Field>
      <Field label="Phone (optional)">
        <input name="phone" maxLength={30} className={inputClass} defaultValue={state.values.phone} />
      </Field>
      <Button type="submit" disabled={pending} className="mt-2 w-full py-2.5">
        {pending ? "Creating…" : "Create business"}
      </Button>
    </form>
  );
}
