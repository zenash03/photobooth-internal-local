"use client";

import { useActionState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { updatePhotoboxPricing, type PricingState } from "./pricing-actions";

export function PhotoboxPricingForm({
  slug,
  id,
  capturePrice,
  printPrice,
}: {
  slug: string;
  id: string;
  capturePrice: number | null;
  printPrice: number | null;
}) {
  const [state, action, pending] = useActionState<PricingState, FormData>(updatePhotoboxPricing.bind(null, slug, id), {
    error: null,
    ok: null,
  });
  return (
    <form action={action} className="grid gap-4 md:grid-cols-2">
      <Field label="Capture fee" hint="One-time session fee in whole rupiah.">
        <input
          name="capturePrice"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          required
          defaultValue={capturePrice ?? ""}
          className={inputClass}
        />
        {capturePrice != null ? <span className="num mt-1 block text-xs text-muted">Saved: {formatIdr(capturePrice)}</span> : null}
      </Field>
      <Field label="Print fee per copy" hint="Charged for each printed copy, in whole rupiah.">
        <input
          name="printPrice"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          required
          defaultValue={printPrice ?? ""}
          className={inputClass}
        />
        {printPrice != null ? <span className="num mt-1 block text-xs text-muted">Saved: {formatIdr(printPrice)}</span> : null}
      </Field>
      <div className="md:col-span-2">
        <p className="mb-3 font-mono text-xs text-muted">IDR · total = capture fee + (print fee × copies)</p>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save pricing"}
        </Button>
      </div>
      <div className="md:col-span-2">
        <FormError message={state.error} />
        <FormSuccess message={state.ok} />
      </div>
    </form>
  );
}
