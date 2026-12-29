"use server";

import * as z from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { DeleteAccountSchema, PasswordChangeSchema, ProfileSchema, type FormState } from "@/lib/auth/definitions";
import { requireUserDoc } from "@/lib/auth/dal";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, deleteSession } from "@/lib/auth/session";
import { usersCollection } from "@/lib/auth/users";
import { deleteAccount, sharedOwnedWorkspaces } from "@/lib/auth/accountData";
import { hit, tooMany } from "@/lib/security/rateLimit";
import { sendEmail } from "@/lib/email/send";
import { accountDeletedEmail } from "@/lib/email/templates";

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

export async function deleteAccountAction(_state: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUserDoc("/account");
  const parsed = DeleteAccountSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { errors: z.flattenError(parsed.error).fieldErrors };
  const limit = await hit(`delete:${user._id.toHexString()}`, 5, 15);
  if (!limit.ok) return { message: tooMany(limit) };
  if (!(await verifyPassword(parsed.data.password, user.passwordHash))) return { errors: { password: ["That isn't your password."] } };

  const shared = await sharedOwnedWorkspaces(user);
  if (shared.length) {
    return { message: `You own ${shared.map((w) => `“${w.name}”`).join(", ")}, which other people still use. Delete ${shared.length === 1 ? "it" : "them"} from the workspace page first.` };
  }
  try {
    await deleteAccount(user);
  } catch (error) {
    console.error("[account] delete failed", error);
    return { message: "We couldn't finish deleting your account just now. Please try again, or contact us and we'll do it for you." };
  }
  await sendEmail(accountDeletedEmail(user.email, user.name));
  await deleteSession();
  redirect("/?account=deleted");
}
