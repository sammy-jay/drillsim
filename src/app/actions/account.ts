"use server";

import * as z from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { PasswordChangeSchema, ProfileSchema, type FormState } from "@/lib/auth/definitions";
import { requireUserDoc } from "@/lib/auth/dal";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";
import { usersCollection } from "@/lib/auth/users";

export async function updateProfile(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUserDoc("/account");
  const values = { name: String(formData.get("name") ?? ""), country: String(formData.get("country") ?? "") };
  const parsed = ProfileSchema.safeParse(values);
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors, values };

  try {
    await (await usersCollection()).updateOne(
      { _id: user._id },
      { $set: { name: parsed.data.name, country: parsed.data.country, updatedAt: new Date() } },
    );
  } catch {
    return { message: "We couldn't save your profile. Please try again.", values };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved.", values: parsed.data };
}

export async function changePassword(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUserDoc("/account");
  const parsed = PasswordChangeSchema.safeParse({
    current: formData.get("current"),
    next: formData.get("next"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };

  if (!(await verifyPassword(parsed.data.current, user.passwordHash))) {
    return { errors: { current: ["That isn't your current password."] } };
  }

  const version = user.sessionVersion + 1;
  try {
    await (await usersCollection()).updateOne(
      { _id: user._id },
      { $set: { passwordHash: await hashPassword(parsed.data.next), sessionVersion: version, updatedAt: new Date() } },
    );
  } catch {
    return { message: "We couldn't change your password. Please try again." };
  }
  // Every other device is signed out by the version bump; keep this one signed in.
  await createSession(user._id.toHexString(), version);
  return { ok: true, message: "Password changed. Other devices have been signed out." };
}

export async function signOutEverywhere() {
  const user = await requireUserDoc("/account");
  await (await usersCollection()).updateOne({ _id: user._id }, { $inc: { sessionVersion: 1 }, $set: { updatedAt: new Date() } });
  await deleteSession();
  redirect("/login");
}
