import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/token";
import { safeNext } from "@/lib/auth/definitions";

/*
 * Optimistic route protection. Only checks that the session cookie is validly signed;
 * the data access layer (src/lib/auth/dal.ts) does the real check against the database
 * on every page, action and route handler that needs the user.
 */

// The metadata images have no file extension, so the static-file rule in the matcher misses them.
const PUBLIC_PATHS = new Set([
  "/",
  "/pricing",
  "/demo",
  "/contact",
  "/terms",
  "/privacy",
  "/refunds",
  "/for-training-managers",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/opengraph-image",
  "/apple-icon",
]);
const AUTH_PATHS = new Set(["/login", "/register"]);

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const signedIn = (await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value)) !== null;

  if (AUTH_PATHS.has(pathname)) {
    if (!signedIn) return NextResponse.next();
    return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get("next")), request.url));
  }

  // Signed-in players get the full game, saved to their account.
  if (pathname === "/demo" && signedIn) return NextResponse.redirect(new URL("/field", request.url));

  // Anyone can check a certificate.
  const isVerify = pathname === "/verify" || pathname.startsWith("/verify/");
  if (PUBLIC_PATHS.has(pathname) || isVerify || signedIn) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    // Everything except API routes, Next internals and static files.
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)",
  ],
};
