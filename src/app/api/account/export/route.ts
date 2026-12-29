import { NextResponse } from "next/server";
import { getCurrentUserDoc } from "@/lib/auth/dal";
import { exportAccount } from "@/lib/auth/accountData";
import { hit } from "@/lib/security/rateLimit";

/** Downloads everything DrillSim holds about the signed-in user as JSON. */
export async function GET() {
  const user = await getCurrentUserDoc();
  if (!user) return NextResponse.json({ error: "Sign in to download your data." }, { status: 401 });
  const limit = await hit(`export:${user._id.toHexString()}`, 10, 60);
  if (!limit.ok) return NextResponse.json({ error: `Too many downloads. Try again in ${limit.retryMinutes} minutes.` }, { status: 429 });
  const body = JSON.stringify(await exportAccount(user), null, 2);
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="drillsim-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
