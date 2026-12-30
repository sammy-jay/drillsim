"use server";

import * as z from "zod";
import { redirect } from "next/navigation";
import { MongoServerError, ObjectId } from "mongodb";
import { getDb, isDatabaseConfigured } from "@/lib/mongodb";
import { ForgotSchema, LoginSchema, ResetSchema, SignupSchema, safeNext, type FormState } from "@/lib/auth/definitions";
import { getDummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";
import { isSessionConfigured } from "@/lib/auth/token";
import { SUSPENDED, emailVerificationRequired, findUserByEmail, hasConfirmedEmail, isSuspended, isVerified, normalizeEmail, usersCollection } from "@/lib/auth/users";
import { consumeEmailToken, createEmailToken, deleteEmailTokens } from "@/lib/auth/emailTokens";
import { sendVerification } from "@/lib/auth/verify";
import { requireUserDoc } from "@/lib/auth/dal";
import { getBaseUrl } from "@/lib/auth/geo";
import { clientIp, hitAll, tooMany } from "@/lib/security/rateLimit";
import { isEmailConfigured, sendEmail } from "@/lib/email/send";
import { passwordChangedEmail, resetPasswordEmail } from "@/lib/email/templates";

const MAX_FAILED_LOGINS = 8;
const LOCKOUT_MINUTES = 15;

function configError(): FormState | null {
  if (!isDatabaseConfigured()) return { message: "Accounts are not available yet: the database (MONGODB_URI) is not configured." };
  if (!isSessionConfigured()) return { message: "Accounts are not available yet: SESSION_SECRET is not configured." };
  return null;
}

export async function signup(_state: FormState, formData: FormData): Promise<FormState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    country: String(formData.get("country") ?? ""),
  };
  const parsed = SignupSchema.safeParse({ ...values, password: formData.get("password") });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  const misconfigured = configError();
  if (misconfigured) return { ...misconfigured, values };

  const { name, email, password, country } = parsed.data;
  const now = new Date();
  let userId: string;
  try {
    // Accounts per network: a classroom can sign up together, a script can't make thousands.
    const ip = await clientIp();
    const limit = await hitAll([
      [`signup:ip:${ip}`, 10, 60],
      [`signup:ip-day:${ip}`, 40, 24 * 60],
    ]);
    if (!limit.ok) return { message: tooMany(limit), values };
    const users = await usersCollection();
    const result = await users.insertOne({
      _id: new ObjectId(),
      email: normalizeEmail(email),
      name,
      passwordHash: await hashPassword(password),
      country,
      sessionVersion: 1,
      emailVerifiedAt: null,
      createdAt: now,
      updatedAt: now,
      subscription: null,
    });
    userId = result.insertedId.toHexString();
    // The account works straight away; the confirmation email follows (unless verification is off).
    if (emailVerificationRequired()) await sendVerification({ _id: result.insertedId, email: normalizeEmail(email), name }).catch((e) => console.error("[auth] verification email failed", e));
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      return { errors: { email: ["An account with this email already exists. Try logging in."] }, values };
    }
    return { message: "We couldn't create your account right now. Please try again.", values };
  }

  await createSession(userId, 1);
  redirect(safeNext(formData.get("next")));
}

export async function login(_state: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = LoginSchema.safeParse({ email: values.email, password: formData.get("password") });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  const misconfigured = configError();
  if (misconfigured) return { ...misconfigured, values };

  const email = normalizeEmail(parsed.data.email);
  let session: { id: string; version: number } | null = null;
  try {
    // Per-address lockout below; this caps one network guessing across many addresses.
    const limit = await hitAll([[`login:ip:${await clientIp()}`, 60, 15]]);
    if (!limit.ok) return { message: tooMany(limit), values };
    const attempts = (await getDb()).collection<{ _id: string; count: number; expiresAt: Date }>("loginAttempts");
    const record = await attempts.findOne({ _id: email });
    if (record && record.count >= MAX_FAILED_LOGINS && record.expiresAt > new Date()) {
      return { message: `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.`, values };
    }

    const user = await findUserByEmail(email);
    // Always run a hash comparison so response time doesn't reveal whether the email exists.
    const ok = await verifyPassword(parsed.data.password, user?.passwordHash ?? (await getDummyHash()));
    if (!user || !ok) {
      await attempts.updateOne(
        { _id: email },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + LOCKOUT_MINUTES * 60_000) } },
        { upsert: true },
      );
      return { message: "Incorrect email or password.", values };
    }
    await attempts.deleteOne({ _id: email });
    // Only told after the right password, so it doesn't reveal which addresses have accounts.
    if (isSuspended(user)) return { message: SUSPENDED, values };
    session = { id: user._id.toHexString(), version: user.sessionVersion };
  } catch {
    return { message: "We couldn't sign you in right now. Please try again.", values };
  }

  await createSession(session.id, session.version);
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  await deleteSession();
  redirect("/");
}

/* ------------------------------------------------------------------ */
/* Password reset                                                      */
/* ------------------------------------------------------------------ */

const RESET_SENT = "If an account uses that address, we've sent it a link to reset the password. Check your inbox and spam folder; the link works for 60 minutes.";

export async function requestPasswordReset(_state: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = ForgotSchema.safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };
  const misconfigured = configError();
  if (misconfigured) return { ...misconfigured, values };
  if (!isEmailConfigured() && process.env.NODE_ENV === "production") {
    return { message: "Password reset by email isn't available yet. Please contact us and we'll help you get back in.", values };
  }

  const email = normalizeEmail(parsed.data.email);
  try {
    const limit = await hitAll([
      [`reset:ip:${await clientIp()}`, 10, 60],
      [`reset:email:${email}`, 3, 60],
    ]);
    if (!limit.ok) return { message: tooMany(limit), values };
    const user = await findUserByEmail(email);
    if (user && !isSuspended(user)) {
      const token = await createEmailToken(user._id, "reset");
      await sendEmail(resetPasswordEmail(user.email, user.name, `${await getBaseUrl()}/reset-password?token=${token}`));
    }
  } catch (error) {
    console.error("[auth] reset request failed", error);
    return { message: "We couldn't send the email right now. Please try again in a moment.", values };
  }
  // The same answer whether or not the address has an account.
  return { ok: true, message: RESET_SENT, values };
}

export async function resetPassword(_state: FormState, formData: FormData): Promise<FormState> {
  const parsed = ResetSchema.safeParse({ token: formData.get("token"), password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const misconfigured = configError();
  if (misconfigured) return misconfigured;

  let session: { id: string; version: number } | null = null;
  try {
    const limit = await hitAll([[`reset-submit:ip:${await clientIp()}`, 20, 60]]);
    if (!limit.ok) return { message: tooMany(limit) };
    const token = await consumeEmailToken(parsed.data.token, "reset");
    if (!token) return { message: "This reset link has expired or has already been used. Ask for a new one." };
    const users = await usersCollection();
    const user = await users.findOneAndUpdate(
      { _id: token.userId },
      {
        $set: { passwordHash: await hashPassword(parsed.data.password), updatedAt: new Date() },
        $inc: { sessionVersion: 1 },
      },
      { returnDocument: "after" },
    );
    if (!user) return { message: "This reset link has expired or has already been used. Ask for a new one." };
    // Opening the emailed link proves the address too.
    if (!hasConfirmedEmail(user)) await users.updateOne({ _id: user._id }, { $set: { emailVerifiedAt: new Date() } });
    await deleteEmailTokens(user._id, "reset");
    await (await getDb()).collection<{ _id: string }>("loginAttempts").deleteOne({ _id: user.email });
    await sendEmail(passwordChangedEmail(user.email, user.name, `${await getBaseUrl()}/contact`));
    session = { id: user._id.toHexString(), version: user.sessionVersion };
  } catch (error) {
    console.error("[auth] reset failed", error);
    return { message: "We couldn't change your password right now. Please try again." };
  }
  await createSession(session.id, session.version);
  redirect("/dashboard?reset=1");
}

/* ------------------------------------------------------------------ */
/* Email confirmation                                                  */
/* ------------------------------------------------------------------ */

export async function resendVerification(): Promise<FormState> {
  const user = await requireUserDoc();
  if (isVerified(user)) return { ok: true, message: "Your email address is already confirmed." };
  const limit = await hitAll([[`verify-resend:${user._id.toHexString()}`, 3, 60]]);
  if (!limit.ok) return { message: tooMany(limit) };
  const sent = await sendVerification(user);
  return sent
    ? { ok: true, message: `Sent. Check ${user.email}, including the spam folder.` }
    : { message: "We couldn't send the email right now. Please try again later." };
}
