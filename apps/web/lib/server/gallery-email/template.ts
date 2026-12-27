import type { MailMessage } from "@/lib/server/mail";

export type GalleryEmailContentInput = {
  recipientEmail: string;
  galleryUrl: string;
  expiresAt: Date;
};

function formatExpiry(expiresAt: Date): string {
  return expiresAt.toLocaleString("en-GB", {
    timeZone: "Asia/Jakarta",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Build the customer gallery delivery email.
 * Callers must not log `galleryUrl`.
 */
export function buildGalleryDeliveryEmail(input: GalleryEmailContentInput): MailMessage {
  const expiry = formatExpiry(input.expiresAt);
  const subject = "Your MemoriAbadi photos are ready";
  const text = [
    "Thank you for visiting MemoriAbadi.",
    "",
    "Your private photo gallery is ready. Open this link to view your collage, download photos, or save a short video:",
    input.galleryUrl,
    "",
    "This gallery is private and only available with this link.",
    `The link expires in 48 hours (around ${expiry} WIB).`,
    "",
    "— MemoriAbadi",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#fff8f0;color:#1f1a24;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff8f0;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border:1px solid #e9dfd3;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 8px 28px;">
              <div style="font-size:13px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#e4572e;">MemoriAbadi</div>
              <h1 style="margin:12px 0 0 0;font-size:24px;line-height:1.25;font-weight:800;color:#1f1a24;">Your Memories are ready</h1>
              <p style="margin:14px 0 0 0;font-size:15px;line-height:1.55;color:#6b6472;">
                Thank you for stopping by. Open your private gallery to browse the collage, download framed and original photos, or save a short video.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px 8px 28px;" align="center">
              <a href="${input.galleryUrl}" style="display:inline-block;background:#e4572e;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:12px 22px;border-radius:999px;">
                Open your gallery
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 28px 28px;">
              <p style="margin:0;font-size:13px;line-height:1.55;color:#6b6472;">
                This gallery is <strong style="color:#1f1a24;">private</strong> — only people with this link can open it.
                The link expires in <strong style="color:#1f1a24;">48 hours</strong> (around ${expiry} WIB).
              </p>
              <p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#6b6472;word-break:break-all;">
                If the button does not work, copy this link:<br />
                <a href="${input.galleryUrl}" style="color:#2e86ab;">${input.galleryUrl}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    to: [input.recipientEmail],
    subject,
    text,
    html,
  };
}
