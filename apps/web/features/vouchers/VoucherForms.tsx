"use client";

import { useActionState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import {
  assignVoucherAction,
  createVoucherAction,
  createVoucherBatchAction,
  disableVoucherAction,
  type ActionResult,
  type CreateVoucherState,
} from "./actions";

const initialCreate: CreateVoucherState = { error: null, created: null, values: {} };
const initial: ActionResult = { error: null, ok: null };

export function CreateVoucherForm({
  slug,
  photoboxes,
  defaultPhotoboxId,
}: {
  slug: string;
  photoboxes: Array<{ id: string; name: string }>;
  defaultPhotoboxId?: string;
}) {
  const [state, action, pending] = useActionState(createVoucherAction.bind(null, slug), initialCreate);
  return (
    <div className="space-y-4">
      {state.created?.length ? <CreatedCodes codes={state.created.map((v) => v.code)} /> : null}
      <form action={action} key={JSON.stringify(state.values)} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <Field label="Photobox">
          <select name="photoboxId" required defaultValue={state.values["photoboxId"] ?? defaultPhotoboxId} className={inputClass}>
            <option value="">Select photobox</option>
            {photoboxes.map((box) => (
              <option key={box.id} value={box.id}>
                {box.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expires on">
          <input name="expiresAt" type="date" required defaultValue={state.values["expiresAt"]} className={inputClass} />
        </Field>
        <Field label="Code (optional)" hint="Leave blank to generate a 6-character booth code.">
          <input name="code" maxLength={6} defaultValue={state.values["code"]} className={inputClass} />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create voucher"}
        </Button>
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={state.error} />
        </div>
      </form>
    </div>
  );
}

export function CreateVoucherBatchForm({
  slug,
  photoboxes,
  defaultPhotoboxId,
}: {
  slug: string;
  photoboxes: Array<{ id: string; name: string }>;
  defaultPhotoboxId?: string;
}) {
  const [state, action, pending] = useActionState(createVoucherBatchAction.bind(null, slug), initialCreate);
  return (
    <div className="space-y-4">
      {state.created?.length ? <CreatedCodes codes={state.created.map((v) => v.code)} /> : null}
      <form action={action} key={JSON.stringify(state.values)} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <Field label="Photobox">
          <select name="photoboxId" required defaultValue={state.values["photoboxId"] ?? defaultPhotoboxId} className={inputClass}>
            <option value="">Select photobox</option>
            {photoboxes.map((box) => (
              <option key={box.id} value={box.id}>
                {box.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expires on">
          <input name="expiresAt" type="date" required defaultValue={state.values["expiresAt"]} className={inputClass} />
        </Field>
        <Field label="How many">
          <input name="quantity" type="number" min={1} max={500} defaultValue={state.values["quantity"] ?? "10"} className={inputClass} />
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Generating…" : "Generate batch"}
        </Button>
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={state.error} />
        </div>
      </form>
    </div>
  );
}

export function DisableVoucherForm({ slug, voucherId }: { slug: string; voucherId: string }) {
  const [state, action, pending] = useActionState(disableVoucherAction.bind(null, slug, voucherId), initial);
  return (
    <form action={action} className="space-y-3">
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Disabling…" : "Disable voucher"}
      </Button>
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
    </form>
  );
}

export function AssignVoucherForm({
  slug,
  voucherId,
  photoboxes,
  currentPhotoboxId,
}: {
  slug: string;
  voucherId: string;
  photoboxes: Array<{ id: string; name: string }>;
  currentPhotoboxId: string;
}) {
  const [state, action, pending] = useActionState(assignVoucherAction.bind(null, slug, voucherId), initial);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
      <Field label="Assign to photobox">
        <select name="photoboxId" required defaultValue={currentPhotoboxId} className={inputClass}>
          {photoboxes.map((box) => (
            <option key={box.id} value={box.id}>
              {box.name}
            </option>
          ))}
        </select>
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Assign"}
      </Button>
      <div className="sm:col-span-2">
        <FormError message={state.error} />
        <FormSuccess message={state.ok} />
      </div>
    </form>
  );
}

function CreatedCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-2xl border border-ok/30 bg-ok-50 p-4">
      <p className="text-sm font-semibold text-ok">
        {codes.length === 1 ? "Voucher created" : `${codes.length} vouchers created`}
      </p>
      <p className="mt-2 font-mono text-sm text-ink">{codes.join("  ")}</p>
    </div>
  );
}
