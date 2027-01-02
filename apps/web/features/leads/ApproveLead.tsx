"use client";

import Link from "next/link";
import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { Button, Card, FormError, buttonClass, inputClass } from "@/components/ui";
import { TRIAL_DAYS, whatsappUrl } from "@/lib/partner-lead";
import { approveLead, type ApproveState } from "./actions";

type Approved = NonNullable<ApproveState["done"]>;
const AddApproved = createContext<(a: Approved) => void>(() => {});

/**
 * Keeps the one-time messages (invitation link and license key) above the list. The list redraws itself
 * and drops approved requests, so the message cannot live inside a request.
 */
export function ApprovedMessages({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Approved[]>([]);
  return (
    <AddApproved value={(a) => setItems((all) => [a, ...all])}>
      {items.map((a) => (
        <ApprovedMessage key={a.slug} done={a} />
      ))}
      {children}
    </AddApproved>
  );
}

function ApprovedMessage({ done }: { done: Approved }) {
  const [copied, setCopied] = useState(false);
  return (
    <Card className="mb-6 space-y-3 border-l-[3px] border-l-ok" data-testid="lead-approved">
      <h2 className="text-[1.3125rem] leading-snug break-words">{done.businessName} now has an account</h2>
      <FormError message={done.warning} />
      <p className="text-sm text-muted">Send this message before you leave the page. The link and the key are shown only once.</p>
      <textarea
        readOnly
        rows={11}
        value={done.message}
        aria-label="Message for the new partner"
        className={`${inputClass} leading-relaxed`}
        data-testid="lead-message"
      />
      <div className="flex flex-wrap items-center gap-3">
        <a href={whatsappUrl(done.phone, done.message)} target="_blank" rel="noreferrer" className={buttonClass("primary")}>
          Send on WhatsApp
        </a>
        <Button type="button" variant="secondary" onClick={() => void navigator.clipboard.writeText(done.message).then(() => setCopied(true))}>
          {copied ? "Copied" : "Copy message"}
        </Button>
        <Link href={`/t/${done.slug}`} target="_blank" className={buttonClass("ghost")}>
          Open business
        </Link>
      </div>
    </Card>
  );
}

/** Creates the business, its trial license and the owner's invitation. */
export function ApproveLead({ leadId, businessName }: { leadId: string; businessName: string }) {
  const add = useContext(AddApproved);
  const [error, action, pending] = useActionState(async (_prev: string | null, formData: FormData) => {
    const result = await approveLead(formData);
    if (result.done) add(result.done);
    return result.error;
  }, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Create an account for ${businessName}?`)) e.preventDefault();
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <input type="hidden" name="leadId" value={leadId} />
      <label className="text-sm font-medium">
        Free trial, one booth
        <select name="trial" className={`${inputClass} mt-1.5 min-w-40`}>
          {TRIAL_DAYS.map((d) => (
            <option key={d} value={d}>
              {d} days
            </option>
          ))}
          <option value="0">No trial</option>
        </select>
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Approve"}
      </Button>
      {error ? (
        <div className="w-full">
          <FormError message={error} />
        </div>
      ) : null}
    </form>
  );
}
