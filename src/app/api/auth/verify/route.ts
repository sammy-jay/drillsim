import { NextResponse, type NextRequest } from "next/server";
import { consumeEmailToken } from "@/lib/auth/emailTokens";
import { usersCollection } from "@/lib/auth/users";
import { isDatabaseConfigured } from "@/lib/mongodb";

/** The link in the confirmation email. Marks the address confirmed and shows the result page. */
export async function GET(request: NextRequest) {
  const done = (status: "ok" | "expired" | "error") => NextResponse.redirect(new URL(`/verify-email?status=${status}`, request.url));
  // Read outside the try: during the build this read is how Next learns the route is dynamic.
  const raw = request.nextUrl.searchParams.get("token");
  if (!isDatabaseConfigured()) return done("error");
  try {
    const token = await consumeEmailToken(raw, "verify");
    if (!token) return done("expired");
    await (await usersCollection()).updateOne({ _id: token.userId }, { $set: { emailVerifiedAt: new Date(), updatedAt: new Date() } });
    return done("ok");
  } catch (error) {
    console.error("[auth] verify failed", error);
    return done("error");
  }
}
