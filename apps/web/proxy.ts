import { auth } from "@/auth";
import { AUTH_FLASH_COOKIE, messageForAuthError } from "@/lib/auth-flash";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const flashCookie = {
  httpOnly: false,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 600,
};

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/login") {
    const error = request.nextUrl.searchParams.get("error");
    if (error) {
      const url = request.nextUrl.clone();
      url.search = "";
      const response = NextResponse.redirect(url);
      const message = messageForAuthError(error);
      if (message) {
        response.cookies.set(AUTH_FLASH_COOKIE, message, flashCookie);
      }
      return response;
    }

    return NextResponse.next();
  }

  const path = request.nextUrl.pathname;
  const session = await auth();

  if (path === "/admin" || path.startsWith("/admin/")) {
    if (!session?.user?.id) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!session?.user?.id) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/login", "/dashboard/:path*", "/t/:path*", "/admin", "/admin/:path*", "/onboarding"],
};
