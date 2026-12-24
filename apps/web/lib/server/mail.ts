export type MailMessage = {
  to: string[];
  subject: string;
  text: string;
  /** Optional HTML body. Resend sends multipart when both text and html are set. */
  html?: string;
};

export type MailResult =
  | { ok: true; providerMessageId: string | null }
  | { ok: false; error: string; retryable: boolean };

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

/**
 * Transactional mail. Uses Resend when RESEND_API_KEY and MAIL_FROM are set.
 * There is no other mailer in this repo; missing config is a retryable failure.
 * `ok: true` means Resend accepted the request — not that the recipient inbox received it.
 */
export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (message.to.length === 0) return { ok: false, error: "no recipients", retryable: false };
  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  const from = process.env["MAIL_FROM"]?.trim();
  if (!apiKey || !from) return { ok: false, error: "mailer not configured", retryable: true };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return {
        ok: false,
        error: `resend ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`,
        retryable: isRetryableStatus(res.status),
      };
    }
    let providerMessageId: string | null = null;
    try {
      const body = (await res.json()) as { id?: unknown };
      if (typeof body.id === "string" && body.id.trim()) providerMessageId = body.id.trim();
    } catch {
      providerMessageId = null;
    }
    return { ok: true, providerMessageId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "mail send failed",
      retryable: true,
    };
  }
}
