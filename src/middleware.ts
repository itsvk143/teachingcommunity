import { getToken } from "next-auth/jwt";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Allow the admin login page itself without a session
  if (pathname === "/admin/login") {
    return NextResponse.next();
  }

  const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
  const token = await getToken({ req, secret });
  const isShortSessionExpired =
    token?.rememberMe === false &&
    Boolean(token?.shortSessionExpiresAt) &&
    Date.now() > Number(token.shortSessionExpiresAt);
  const activeToken =
    token && !token.suspended && !token.expired && !isShortSessionExpired
      ? token
      : null;

  // Protect /admin/* routes (Admin only)
  if (pathname.startsWith("/admin")) {
    if (!activeToken) {
      return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    if (activeToken.role !== "admin") {
      return NextResponse.redirect(new URL("/unauthorized", req.url));
    }
  }

  // Protect /dashboard/* and /inbox/* (Authenticated users only)
  if (pathname.startsWith("/dashboard") || pathname.startsWith("/inbox")) {
    if (!activeToken) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Protect /teachersadmin/* and /nonteachersadmin/*
  // /new and /[id]/edit are used by authenticated users for their own profiles;
  // list and management views are restricted to admins.
  if (
    pathname.startsWith("/teachersadmin") ||
    pathname.startsWith("/nonteachersadmin")
  ) {
    if (!activeToken) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const isSelfServiceRoute =
      pathname === "/teachersadmin/new" ||
      pathname === "/nonteachersadmin/new" ||
      /^\/(teachersadmin|nonteachersadmin)\/[^/]+\/edit$/.test(pathname);

    if (!isSelfServiceRoute && activeToken.role !== "admin") {
      return NextResponse.redirect(new URL("/unauthorized", req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/dashboard/:path*",
    "/inbox/:path*",
    "/teachersadmin/:path*",
    "/nonteachersadmin/:path*",
  ],
};
