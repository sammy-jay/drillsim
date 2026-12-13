"use server";

import * as z from "zod";
import { redirect } from "next/navigation";
import { MongoServerError, ObjectId } from "mongodb";
import { getDb, isDatabaseConfigured } from "@/lib/mongodb";
import { LoginSchema, SignupSchema, safeNext, type FormState } from "@/lib/auth/definitions";
import { getDummyHash, hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";
import { isSessionConfigured } from "@/lib/auth/token";
import { findUserByEmail, normalizeEmail, usersCollection } from "@/lib/auth/users";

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
    const users = await usersCollection();
    const result = await users.insertOne({
      _id: new ObjectId(),
      email: normalizeEmail(email),
      name,
      passwordHash: await hashPassword(password),
      country,
      sessionVersion: 1,
      createdAt: now,
      updatedAt: now,
      subscription: null,
    });
    userId = result.insertedId.toHexString();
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
