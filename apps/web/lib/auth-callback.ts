/**
 * Allow only same-origin relative paths for post-login redirects.
 * Blocks protocol-relative and absolute URLs.
 */
export function safeAuthCallbackUrl(
  raw: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (typeof raw !== "string") return fallback;
  const value = raw.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  // Keep invitation tokens and other query strings intact.
  if (value.length > 2048) return fallback;
  return value;
}
