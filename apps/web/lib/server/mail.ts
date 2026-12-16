export type MailMessage = {
  to: string[];
  subject: string;
  text: string;
};

export type MailResult = { ok: true } | { ok: false; error: string };

/**
 * Transactional mail. Uses Resend when RESEND_API_KEY and MAIL_FROM are set.
 * There is no other mailer in this repo; missing config is a retryable failure.
 */
export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (message.to.length === 0) return { ok: false, error: "no recipients" };
  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  const from = process.env["MAIL_FROM"]?.trim();
  if (!apiKey || !from) return { ok: false, error: "mailer not configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: message.to, subject: message.subject, text: message.text }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return { ok: false, error: `resend ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "mail send failed" };
  }
}
