/**
 * Canonical public origin for customer-facing links.
 * Never derived from request Host headers.
 */
export function publicAppBaseUrl(env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): string {
  const raw = env["PUBLIC_BASE_URL"]?.trim();
  if (!raw) {
    throw new Error("PUBLIC_BASE_URL is not set");
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("PUBLIC_BASE_URL must be a valid absolute URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("PUBLIC_BASE_URL must use http or https");
  }
  // Origin only — strip any accidental path (e.g. pasted Midtrans webhook URL).
  return url.origin;
}

/** Customer gallery URL for a raw delivery token. Never log the result. */
export function galleryUrlForToken(
  rawToken: string,
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): string {
  const token = rawToken.trim();
  if (!token) throw new Error("Delivery token is required");
  return `${publicAppBaseUrl(env)}/d/${encodeURIComponent(token)}`;
}
