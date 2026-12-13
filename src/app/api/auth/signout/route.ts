import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/token";
import { safeNext } from "@/lib/auth/definitions";

/**
 * Clears a session cookie the data access layer rejected (user deleted, password changed
 * elsewhere, database reset) and sends the visitor to sign in again.
 */
export function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const login = new URL("/login", request.url);
  login.searchParams.set("next", next);
  const response = NextResponse.redirect(login);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
