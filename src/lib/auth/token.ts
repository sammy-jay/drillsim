import { SignJWT, jwtVerify } from "jose";

/*
 * Signed session token. Kept free of `next/headers` so the proxy can verify it too.
 * The token only carries the user id and a session version; everything else is read
 * from the database by the data access layer.
 */

export const SESSION_COOKIE = "drillsim_session";
export const SESSION_DAYS = 30;

export type SessionPayload = { sub: string; v: number };

function secretKey(): Uint8Array | null {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  return new TextEncoder().encode(secret);
}

export function isSessionConfigured() {
  return secretKey() !== null;
}

export async function signSessionToken(payload: SessionPayload, expiresAt: Date) {
  const key = secretKey();
  if (!key) throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  return new SignJWT({ v: payload.v })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(key);
}

export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  const key = secretKey();
  if (!token || !key) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.v !== "number") return null;
    return { sub: payload.sub, v: payload.v };
  } catch {
    return null;
  }
}
