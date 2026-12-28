import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Apply no-store headers to tokenized gallery paths so shared caches never
 * retain private delivery links or HTML.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/d/") ||
    pathname.startsWith("/api/d/") ||
    pathname.startsWith("/invitations/")
  ) {
    const response = NextResponse.next();
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/d/:path*", "/api/d/:path*", "/invitations/:path*"],
};
