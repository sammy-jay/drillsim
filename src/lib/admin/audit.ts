import "server-only";
import type { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import type { UserDoc } from "@/lib/auth/users";

/*
 * Every change made from the admin dashboard is logged: who did what to which account,
 * workspace or certificate, and when. Kept for two years.
 *
 *   adminAudit { at, adminId, adminEmail, action, targetType, targetId, targetLabel, details }
 */

export type AuditTarget = { type: "user" | "workspace" | "certificate" | "message" | "error" | "system"; id: string; label: string };

type AuditDoc = {
  _id?: ObjectId;
  at: Date;
  adminId: ObjectId;
  adminEmail: string;
  action: string;
  targetType: AuditTarget["type"];
  targetId: string;
  targetLabel: string;
  details: string;
};

export type AuditView = { id: string; at: string; adminEmail: string; action: string; targetType: string; targetId: string; targetLabel: string; details: string };

async function col() {
  return (await getDb()).collection<AuditDoc>("adminAudit");
}

export async function audit(admin: UserDoc, action: string, target: AuditTarget, details = "") {
  await (await col()).insertOne({
    at: new Date(),
    adminId: admin._id,
    adminEmail: admin.email,
    action,
    targetType: target.type,
    targetId: target.id,
    targetLabel: target.label.slice(0, 200),
    details: details.slice(0, 500),
  });
}

export async function listAudit(opts: { targetId?: string; page?: number; size?: number } = {}) {
  const size = opts.size ?? 50;
  const page = Math.max(1, opts.page ?? 1);
  const filter = opts.targetId ? { targetId: opts.targetId } : {};
  const c = await col();
  const [docs, total] = await Promise.all([
    c.find(filter).sort({ at: -1 }).skip((page - 1) * size).limit(size).toArray(),
    c.countDocuments(filter),
  ]);
  const rows: AuditView[] = docs.map((d) => ({
    id: d._id!.toHexString(),
    at: d.at.toISOString(),
    adminEmail: d.adminEmail,
    action: d.action,
    targetType: d.targetType,
    targetId: d.targetId,
    targetLabel: d.targetLabel,
    details: d.details,
  }));
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / size)) };
}
