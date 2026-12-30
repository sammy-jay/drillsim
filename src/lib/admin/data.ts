import "server-only";
import { ObjectId, type Filter } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { hasConfirmedEmail, hasProGrant, isSuspended, planOf, toObjectId, type UserDoc } from "@/lib/auth/users";
import { PRO_PRICES, type BillingInterval, type Currency } from "@/lib/billing/plans";
import { COURSES, EXAM_PASS, PATHS, TOTALS, lessonId } from "@/lib/learn/catalog";
import { LEARN_KEY, sanitizeLearn, type LearnState } from "@/lib/learn/state";
import type { CertificateDoc } from "@/lib/learn/certificates";
import { traineeStats, type ResultInput, type ResultView } from "@/lib/training/results";
import type { Licence } from "@/lib/workspace/licence";
import type { Role } from "@/lib/workspace/types";
import { isAdminEmail } from "./auth";

/*
 * Read side of the admin dashboard: counts, lists and detail views across every account and
 * workspace. Only admin pages call these (each page checks requireAdmin first).
 */

const DAY = 24 * 60 * 60 * 1000;
export const PAGE_SIZE = 50;

type WorkspaceDoc = { _id: ObjectId; name: string; createdBy: ObjectId; createdAt: Date; updatedAt: Date; licence?: Licence | null };
type MemberDoc = { _id: ObjectId; workspaceId: ObjectId; userId: ObjectId; role: Role; joinedAt: Date };
type ResultDoc = ResultInput & { _id: ObjectId; workspaceId: ObjectId; userId: ObjectId; userName: string; at: Date };
type ContactDoc = {
  _id: ObjectId;
  name: string;
  email: string;
  organisation?: string;
  teamSize?: string;
  topic: string;
  message: string;
  userId: string | null;
  createdAt: Date;
  handled: boolean;
  handledAt?: Date | null;
  handledBy?: string | null;
};
type ErrorDoc = { _id: string; source: string; kind: string; path: string; message: string; stack: string; digest: string | null; count: number; firstAt: Date; lastAt: Date };

async function cols() {
  const db = await getDb();
  return {
    users: db.collection<UserDoc>("users"),
    userData: db.collection<{ userId: ObjectId; key: string; value: unknown; updatedAt: Date }>("userData"),
    ws: db.collection<WorkspaceDoc>("workspaces"),
    members: db.collection<MemberDoc>("workspaceMembers"),
    wells: db.collection<{ _id: ObjectId; workspaceId: ObjectId; name: string; status: string; updatedAt: Date; updatedByName: string }>("workspaceWells"),
    invites: db.collection<{ workspaceId: ObjectId; expiresAt: Date; revoked?: boolean }>("workspaceInvites"),
    activity: db.collection<{ workspaceId: ObjectId; at: Date; userName: string; text: string }>("workspaceActivity"),
    results: db.collection<ResultDoc>("workspaceResults"),
    certs: db.collection<CertificateDoc>("certificates"),
    contact: db.collection<ContactDoc>("contactRequests"),
    errors: db.collection<ErrorDoc>("errorLog"),
  };
}

/** Escapes user input for a case-insensitive "contains" search. */
const contains = (q: string) => new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** Pro from any source, as the app sees it (team licences are counted separately). */
export function planLabel(u: UserDoc, now = Date.now()) {
  if (planOf(u.subscription, now) === "pro") return "Pro (paid)";
  if (hasProGrant(u, now)) return "Pro (complimentary)";
  return "Free";
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

export type DayCount = { day: string; n: number };

/** The last `days` calendar days (UTC), oldest first, with zero for quiet days. */
function fillDays(rows: { _id: string; n: number }[], days: number, now: Date): DayCount[] {
  const by = new Map(rows.map((r) => [r._id, r.n]));
  const out: DayCount[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now.getTime() - i * DAY).toISOString().slice(0, 10);
    out.push({ day, n: by.get(day) ?? 0 });
  }
  return out;
}

export async function overview(now: Date) {
  const c = await cols();
  const since = (d: number) => new Date(now.getTime() - d * DAY);
  const perDay = (field: string, from: Date) => [
    { $match: { [field]: { $gte: from } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: `$${field}` } }, n: { $sum: 1 } } },
  ];
  const [
    users,
    verified,
    new7,
    new30,
    active7,
    active30,
    suspended,
    subscribed,
    grants,
    workspaces,
    licensed,
    certificates,
    attempts7,
    passes7,
    openMessages,
    errors24,
    signupDays,
    attemptDays,
    recentUsers,
    recentMessages,
  ] = await Promise.all([
    c.users.countDocuments({}),
    c.users.countDocuments({ emailVerifiedAt: { $ne: null } }),
    c.users.countDocuments({ createdAt: { $gte: since(7) } }),
    c.users.countDocuments({ createdAt: { $gte: since(30) } }),
    c.users.countDocuments({ lastSeenAt: { $gte: since(7) } }),
    c.users.countDocuments({ lastSeenAt: { $gte: since(30) } }),
    c.users.countDocuments({ suspendedAt: { $ne: null } }),
    c.users.find({ subscription: { $ne: null } }, { projection: { subscription: 1 } }).toArray(),
    c.users.countDocuments({ "proGrant.until": { $gt: now } }),
    c.ws.countDocuments({}),
    c.ws.find({ "licence.until": { $gt: now } }, { projection: { licence: 1 } }).toArray(),
    c.certs.countDocuments({ revokedAt: { $in: [null] } }),
    c.results.countDocuments({ at: { $gte: since(7) }, score: { $ne: null } }),
    c.results.countDocuments({ at: { $gte: since(7) }, passed: true }),
    c.contact.countDocuments({ handled: false }),
    c.errors.countDocuments({ lastAt: { $gte: since(1) } }),
    c.users.aggregate<{ _id: string; n: number }>(perDay("createdAt", since(29))).toArray(),
    c.results.aggregate<{ _id: string; n: number }>(perDay("at", since(29))).toArray(),
    c.users.find({}, { projection: { name: 1, email: 1, createdAt: 1, country: 1, emailVerifiedAt: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(),
    c.contact.find({ handled: false }).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);

  // Paying subscribers and monthly recurring revenue, per currency (yearly counted as a twelfth).
  const mrr: Record<Currency, number> = { USD: 0, NGN: 0 };
  const byProvider = { stripe: 0, paystack: 0 };
  let paying = 0;
  let cancelling = 0;
  for (const u of subscribed) {
    const s = u.subscription;
    if (!s || planOf(s, now.getTime()) !== "pro") continue;
    paying++;
    byProvider[s.provider]++;
    if (s.cancelAtPeriodEnd || s.status === "canceled") {
      cancelling++;
      continue;
    }
    const cur: Currency = s.provider === "paystack" ? "NGN" : "USD";
    const interval: BillingInterval = s.interval ?? "monthly";
    mrr[cur] += interval === "yearly" ? PRO_PRICES.yearly[cur] / 12 : PRO_PRICES.monthly[cur];
  }

  return {
    users,
    verified,
    new7,
    new30,
    active7,
    active30,
    suspended,
    paying,
    cancelling,
    byProvider,
    mrr: { USD: Math.round(mrr.USD), NGN: Math.round(mrr.NGN) },
    grants,
    workspaces,
    licences: licensed.length,
    licensedSeats: licensed.reduce((a, w) => a + (w.licence?.seats ?? 0), 0),
    certificates,
    attempts7,
    passRate7: attempts7 ? passes7 / attempts7 : null,
    openMessages,
    errors24,
    signups: fillDays(signupDays, 30, now),
    attempts: fillDays(attemptDays, 30, now),
    recentUsers: recentUsers.map((u) => ({ id: u._id.toHexString(), name: u.name, email: u.email, country: u.country, createdAt: u.createdAt.toISOString(), verified: hasConfirmedEmail(u) })),
    recentMessages: recentMessages.map((m) => ({ id: m._id.toHexString(), name: m.name, email: m.email, topic: m.topic, createdAt: m.createdAt.toISOString() })),
  };
}

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

export const USER_FILTERS = [
  { id: "all", label: "Everyone" },
  { id: "students", label: "Learners" },
  { id: "instructors", label: "Instructors" },
  { id: "pro", label: "Pro" },
  { id: "free", label: "Free" },
  { id: "unverified", label: "Unconfirmed email" },
  { id: "inactive", label: "Inactive 30 days" },
  { id: "suspended", label: "Suspended" },
] as const;
export type UserFilter = (typeof USER_FILTERS)[number]["id"];
export const isUserFilter = (v: unknown): v is UserFilter => USER_FILTERS.some((f) => f.id === v);

export type UserRow = {
  id: string;
  name: string;
  email: string;
  country: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  verified: boolean;
  suspended: boolean;
  plan: string;
  admin: boolean;
  instructor: boolean;
  workspaces: number;
  lessons: number;
  exams: number;
};

/** Mongo filter for "Pro right now" from a paid subscription or a complimentary grant. */
function proFilter(now: Date): Filter<UserDoc> {
  const grace = new Date(now.getTime() - 2 * DAY);
  return {
    $or: [
      { "subscription.status": { $in: ["active", "trialing"] }, $or: [{ "subscription.currentPeriodEnd": null }, { "subscription.currentPeriodEnd": { $gt: grace } }] },
      { "subscription.status": { $in: ["canceled", "past_due"] }, "subscription.currentPeriodEnd": { $gt: now } },
      { "proGrant.until": { $gt: now } },
    ],
  } as Filter<UserDoc>;
}

async function instructorIds() {
  const c = await cols();
  return (await c.members.distinct("userId", { role: { $in: ["owner", "admin"] } })) as ObjectId[];
}

function learnSummary(value: unknown) {
  const l = sanitizeLearn(value);
  const lessons = new Set(l.completed).size;
  const exams = Object.values(l.exams).filter((e) => e.best >= EXAM_PASS).length;
  return { l, lessons, exams };
}

export async function listUsers(opts: { q: string; filter: UserFilter; page: number }, now: Date) {
  const c = await cols();
  const and: Filter<UserDoc>[] = [];
  const q = opts.q.trim().slice(0, 100);
  if (q) {
    const id = toObjectId(q);
    and.push(id ? { _id: id } : { $or: [{ name: contains(q) }, { email: contains(q) }] });
  }
  const pro = proFilter(now);
  switch (opts.filter) {
    case "pro":
      and.push(pro);
      break;
    case "free":
      and.push({ $nor: [pro] } as Filter<UserDoc>);
      break;
    case "unverified":
      and.push({ emailVerifiedAt: { $in: [null] } } as Filter<UserDoc>);
      break;
    case "suspended":
      and.push({ suspendedAt: { $ne: null } } as Filter<UserDoc>);
      break;
    case "inactive":
      and.push({ $or: [{ lastSeenAt: { $lt: new Date(now.getTime() - 30 * DAY) } }, { lastSeenAt: { $in: [null] } }] } as Filter<UserDoc>);
      break;
    case "instructors":
      and.push({ _id: { $in: await instructorIds() } });
      break;
    case "students":
      and.push({ _id: { $nin: await instructorIds() } });
      break;
  }
  const filter: Filter<UserDoc> = and.length ? { $and: and } : {};
  const page = Math.max(1, opts.page);
  const [docs, total] = await Promise.all([
    c.users
      .find(filter, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray(),
    c.users.countDocuments(filter),
  ]);
  const ids = docs.map((d) => d._id);
  const [learn, memberships] = await Promise.all([
    c.userData.find({ userId: { $in: ids }, key: LEARN_KEY }, { projection: { userId: 1, value: 1 } }).toArray(),
    c.members.find({ userId: { $in: ids } }, { projection: { userId: 1, role: 1 } }).toArray(),
  ]);
  const learnBy = new Map(learn.map((d) => [d.userId.toHexString(), learnSummary(d.value)]));
  const rows: UserRow[] = docs.map((u) => {
    const id = u._id.toHexString();
    const mine = memberships.filter((m) => m.userId.equals(u._id));
    const ls = learnBy.get(id);
    return {
      id,
      name: u.name,
      email: u.email,
      country: u.country,
      createdAt: u.createdAt.toISOString(),
      lastSeenAt: iso(u.lastSeenAt),
      verified: hasConfirmedEmail(u),
      suspended: isSuspended(u),
      plan: planLabel(u, now.getTime()),
      admin: isAdminEmail(u.email),
      instructor: mine.some((m) => m.role !== "member"),
      workspaces: mine.length,
      lessons: ls?.lessons ?? 0,
      exams: ls?.exams ?? 0,
    };
  });
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export type CourseProgress = { id: string; title: string; path: string; lessonsDone: number; lessons: number; examBest: number | null; examAt: string | null };

function courseProgress(l: LearnState): CourseProgress[] {
  const done = new Set(l.completed);
  return COURSES.map((c) => ({
    id: c.id,
    title: c.title,
    path: c.pathTitle,
    lessonsDone: c.lessons.filter((x) => done.has(lessonId(c.id, x.slug))).length,
    lessons: c.lessons.length,
    examBest: l.exams[c.id]?.best ?? null,
    examAt: l.exams[c.id]?.at ?? null,
  })).filter((c) => c.lessonsDone > 0 || c.examBest !== null);
}

export async function getUserDetail(id: string, now: Date) {
  const _id = toObjectId(id);
  if (!_id) return null;
  const c = await cols();
  const u = await c.users.findOne({ _id });
  if (!u) return null;
  const [learnDoc, memberships, results, certs, messages, dataKeys] = await Promise.all([
    c.userData.findOne({ userId: _id, key: LEARN_KEY }),
    c.members.find({ userId: _id }).toArray(),
    c.results.find({ userId: _id }).sort({ at: -1 }).limit(200).toArray(),
    c.certs.find({ userId: _id }).sort({ issuedAt: 1 }).toArray(),
    c.contact.find({ email: u.email }).sort({ createdAt: -1 }).limit(20).toArray(),
    c.userData.find({ userId: _id }, { projection: { key: 1, updatedAt: 1 } }).toArray(),
  ]);
  const wsDocs = await c.ws.find({ _id: { $in: memberships.map((m) => m.workspaceId) } }).toArray();
  const counts = await c.members
    .aggregate<{ _id: ObjectId; n: number }>([{ $match: { workspaceId: { $in: wsDocs.map((w) => w._id) } } }, { $group: { _id: "$workspaceId", n: { $sum: 1 } } }])
    .toArray();
  const ls = learnSummary(learnDoc?.value);
  const views: ResultView[] = results.map((r) => ({
    id: r._id.toHexString(),
    at: r.at.toISOString(),
    userId: id,
    userName: r.userName,
    you: false,
    scenario: r.scenario,
    score: r.score,
    passed: r.passed,
    seconds: r.seconds,
    summary: r.summary,
    parts: r.parts,
    faults: r.faults,
  }));
  const stats = traineeStats(views, [{ userId: id, name: u.name }])[0];
  const sub = u.subscription ?? null;
  return {
    id,
    name: u.name,
    email: u.email,
    country: u.country,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
    lastSeenAt: iso(u.lastSeenAt),
    verified: hasConfirmedEmail(u),
    verifiedAt: iso(u.emailVerifiedAt),
    suspendedAt: iso(u.suspendedAt),
    suspendReason: u.suspendReason ?? null,
    admin: isAdminEmail(u.email),
    plan: planLabel(u, now.getTime()),
    subscription: sub
      ? {
          provider: sub.provider,
          status: sub.status,
          interval: sub.interval,
          currentPeriodEnd: iso(sub.currentPeriodEnd),
          cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          subscriptionId: sub.subscriptionId,
          updatedAt: iso(sub.updatedAt),
        }
      : null,
    stripeCustomerId: u.stripeCustomerId ?? null,
    paystackCustomerCode: u.paystackCustomerCode ?? null,
    proGrant: u.proGrant ? { until: u.proGrant.until.toISOString(), reason: u.proGrant.reason, by: u.proGrant.by, active: u.proGrant.until > now } : null,
    learning: {
      lessons: ls.lessons,
      totalLessons: TOTALS.lessons,
      examsPassed: ls.exams,
      totalCourses: TOTALS.courses,
      days: ls.l.days.length,
      lastDay: ls.l.days.at(-1) ?? null,
      cards: Object.keys(ls.l.cards).length,
      courses: courseProgress(ls.l),
    },
    training: { stats, recent: views.slice(0, 15) },
    certificates: certs.map((x) => ({ code: x._id, pathTitle: x.pathTitle, name: x.name, completedAt: x.completedAt, issuedAt: x.issuedAt.toISOString(), revokedAt: iso(x.revokedAt) })),
    workspaces: memberships.map((m) => {
      const w = wsDocs.find((x) => x._id.equals(m.workspaceId));
      return { id: m.workspaceId.toHexString(), name: w?.name ?? "(deleted)", role: m.role, joinedAt: m.joinedAt.toISOString(), members: counts.find((x) => x._id.equals(m.workspaceId))?.n ?? 0 };
    }),
    messages: messages.map((m) => ({ id: m._id.toHexString(), topic: m.topic, message: m.message, createdAt: m.createdAt.toISOString(), handled: m.handled })),
    saved: dataKeys.map((d) => ({ key: d.key, updatedAt: d.updatedAt.toISOString() })).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  };
}

export type UserDetail = NonNullable<Awaited<ReturnType<typeof getUserDetail>>>;

/* ------------------------------------------------------------------ */
/* Workspaces                                                          */
/* ------------------------------------------------------------------ */

export const WORKSPACE_FILTERS = [
  { id: "all", label: "All" },
  { id: "licensed", label: "Team licence" },
  { id: "expiring", label: "Licence ends within 30 days" },
  { id: "unlicensed", label: "No licence" },
] as const;
export type WorkspaceFilter = (typeof WORKSPACE_FILTERS)[number]["id"];
export const isWorkspaceFilter = (v: unknown): v is WorkspaceFilter => WORKSPACE_FILTERS.some((f) => f.id === v);

export async function listWorkspaces(opts: { q: string; filter: WorkspaceFilter; page: number }, now: Date) {
  const c = await cols();
  const and: Filter<WorkspaceDoc>[] = [];
  const q = opts.q.trim().slice(0, 100);
  if (q) {
    const id = toObjectId(q);
    and.push(id ? { _id: id } : { name: contains(q) });
  }
  if (opts.filter === "licensed") and.push({ "licence.until": { $gt: now } } as Filter<WorkspaceDoc>);
  if (opts.filter === "expiring") and.push({ "licence.until": { $gt: now, $lt: new Date(now.getTime() + 30 * DAY) } } as Filter<WorkspaceDoc>);
  if (opts.filter === "unlicensed") and.push({ $or: [{ licence: null }, { licence: { $exists: false } }, { "licence.until": { $lte: now } }] } as Filter<WorkspaceDoc>);
  const filter: Filter<WorkspaceDoc> = and.length ? { $and: and } : {};
  const page = Math.max(1, opts.page);
  const [docs, total] = await Promise.all([
    c.ws.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    c.ws.countDocuments(filter),
  ]);
  const ids = docs.map((d) => d._id);
  const group = (field: string) => [{ $match: { workspaceId: { $in: ids } } }, { $group: { _id: "$workspaceId", n: { $sum: 1 }, last: { $max: `$${field}` } } }];
  const [members, wells, results, owners] = await Promise.all([
    c.members.aggregate<{ _id: ObjectId; n: number }>(group("joinedAt")).toArray(),
    c.wells.aggregate<{ _id: ObjectId; n: number }>(group("updatedAt")).toArray(),
    c.results.aggregate<{ _id: ObjectId; n: number; last: Date }>(group("at")).toArray(),
    c.members.find({ workspaceId: { $in: ids }, role: "owner" }).toArray(),
  ]);
  const ownerUsers = await c.users.find({ _id: { $in: owners.map((o) => o.userId) } }, { projection: { name: 1, email: 1 } }).toArray();
  const n = (rows: { _id: ObjectId; n: number }[], id: ObjectId) => rows.find((r) => r._id.equals(id))?.n ?? 0;
  const rows = docs.map((w) => {
    const o = owners.find((x) => x.workspaceId.equals(w._id));
    const ou = o ? ownerUsers.find((u) => u._id.equals(o.userId)) : undefined;
    const r = results.find((x) => x._id.equals(w._id));
    return {
      id: w._id.toHexString(),
      name: w.name,
      createdAt: w.createdAt.toISOString(),
      owner: ou ? { id: ou._id.toHexString(), name: ou.name, email: ou.email } : null,
      members: n(members, w._id),
      wells: n(wells, w._id),
      attempts: r?.n ?? 0,
      lastAttempt: iso(r?.last),
      licence: w.licence ? { seats: w.licence.seats, until: w.licence.until.toISOString(), active: w.licence.until > now, reference: w.licence.reference ?? null } : null,
    };
  });
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getWorkspaceDetail(id: string, now: Date) {
  const _id = toObjectId(id);
  if (!_id) return null;
  const c = await cols();
  const w = await c.ws.findOne({ _id });
  if (!w) return null;
  const [members, wells, invites, activity, results] = await Promise.all([
    c.members.find({ workspaceId: _id }).sort({ joinedAt: 1, _id: 1 }).toArray(),
    c.wells.find({ workspaceId: _id }, { projection: { name: 1, status: 1, updatedAt: 1, updatedByName: 1 } }).sort({ updatedAt: -1 }).limit(100).toArray(),
    c.invites.countDocuments({ workspaceId: _id, expiresAt: { $gt: now }, revoked: { $ne: true } }),
    c.activity.find({ workspaceId: _id }).sort({ at: -1 }).limit(40).toArray(),
    c.results.find({ workspaceId: _id }).sort({ at: -1 }).limit(2000).toArray(),
  ]);
  const people = await c.users.find({ _id: { $in: members.map((m) => m.userId) } }, { projection: { name: 1, email: 1, lastSeenAt: 1, suspendedAt: 1 } }).toArray();
  const seats = w.licence && w.licence.until > now ? w.licence.seats : 0;
  const memberRows = members.map((m, i) => {
    const u = people.find((p) => p._id.equals(m.userId));
    return {
      userId: m.userId.toHexString(),
      name: u?.name ?? "(deleted account)",
      email: u?.email ?? "",
      role: m.role,
      joinedAt: m.joinedAt.toISOString(),
      lastSeenAt: iso(u?.lastSeenAt),
      suspended: Boolean(u?.suspendedAt),
      seat: i < seats,
    };
  });
  const views: ResultView[] = results.map((r) => ({
    id: r._id.toHexString(),
    at: r.at.toISOString(),
    userId: r.userId.toHexString(),
    userName: r.userName,
    you: false,
    scenario: r.scenario,
    score: r.score,
    passed: r.passed,
    seconds: r.seconds,
    summary: r.summary,
    parts: r.parts,
    faults: r.faults,
  }));
  return {
    id,
    name: w.name,
    createdAt: w.createdAt.toISOString(),
    licence: w.licence
      ? { seats: w.licence.seats, until: w.licence.until.toISOString(), active: w.licence.until > now, reference: w.licence.reference ?? null, grantedAt: w.licence.grantedAt.toISOString(), used: Math.min(members.length, w.licence.seats) }
      : null,
    members: memberRows,
    wells: wells.map((x) => ({ id: x._id.toHexString(), name: x.name, status: x.status, updatedAt: x.updatedAt.toISOString(), updatedByName: x.updatedByName })),
    invites,
    activity: activity.map((a) => ({ at: a.at.toISOString(), userName: a.userName, text: a.text })),
    trainees: traineeStats(views, memberRows.map((m) => ({ userId: m.userId, name: m.name }))),
    attempts: views.length,
  };
}

export type WorkspaceDetail = NonNullable<Awaited<ReturnType<typeof getWorkspaceDetail>>>;

/* ------------------------------------------------------------------ */
/* Billing                                                             */
/* ------------------------------------------------------------------ */

export async function billing(now: Date) {
  const c = await cols();
  const [subs, grants, licences] = await Promise.all([
    c.users.find({ subscription: { $ne: null } }, { projection: { name: 1, email: 1, subscription: 1 } }).sort({ "subscription.updatedAt": -1 }).limit(500).toArray(),
    c.users.find({ proGrant: { $ne: null } }, { projection: { name: 1, email: 1, proGrant: 1 } }).sort({ "proGrant.until": -1 }).limit(500).toArray(),
    c.ws.find({ licence: { $ne: null, $exists: true } }).sort({ "licence.until": 1 }).limit(500).toArray(),
  ]);
  const memberCounts = await c.members
    .aggregate<{ _id: ObjectId; n: number }>([{ $match: { workspaceId: { $in: licences.map((w) => w._id) } } }, { $group: { _id: "$workspaceId", n: { $sum: 1 } } }])
    .toArray();
  return {
    subscriptions: subs.map((u) => {
      const s = u.subscription!;
      return {
        userId: u._id.toHexString(),
        name: u.name,
        email: u.email,
        provider: s.provider,
        status: s.status,
        interval: s.interval,
        currentPeriodEnd: iso(s.currentPeriodEnd),
        cancelAtPeriodEnd: s.cancelAtPeriodEnd,
        pro: planOf(s, now.getTime()) === "pro",
        updatedAt: iso(s.updatedAt),
      };
    }),
    grants: grants.map((u) => ({ userId: u._id.toHexString(), name: u.name, email: u.email, until: u.proGrant!.until.toISOString(), reason: u.proGrant!.reason, by: u.proGrant!.by, active: u.proGrant!.until > now })),
    licences: licences.map((w) => ({
      id: w._id.toHexString(),
      name: w.name,
      seats: w.licence!.seats,
      members: memberCounts.find((x) => x._id.equals(w._id))?.n ?? 0,
      until: w.licence!.until.toISOString(),
      active: w.licence!.until > now,
      reference: w.licence!.reference ?? null,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Learning                                                            */
/* ------------------------------------------------------------------ */

/** Progress across every learner, per course. Reads all saved progress (fine into the tens of thousands). */
export async function learningStats() {
  const c = await cols();
  const docs = await c.userData.find({ key: LEARN_KEY }, { projection: { value: 1 } }).limit(50_000).toArray();
  const per = new Map(COURSES.map((x) => [x.id, { started: 0, finished: 0, examTaken: 0, examPassed: 0, bestSum: 0 }]));
  let active = 0;
  let lessons = 0;
  for (const d of docs) {
    const l = sanitizeLearn(d.value);
    const done = new Set(l.completed);
    if (done.size || Object.keys(l.exams).length) active++;
    lessons += done.size;
    for (const course of COURSES) {
      const s = per.get(course.id)!;
      const n = course.lessons.filter((x) => done.has(lessonId(course.id, x.slug))).length;
      if (n) s.started++;
      if (n === course.lessons.length) s.finished++;
      const e = l.exams[course.id];
      if (e) {
        s.examTaken++;
        s.bestSum += e.best;
        if (e.best >= EXAM_PASS) s.examPassed++;
      }
    }
  }
  const certs = await c.certs.aggregate<{ _id: string; n: number }>([{ $match: { revokedAt: { $in: [null] } } }, { $group: { _id: "$pathId", n: { $sum: 1 } } }]).toArray();
  return {
    learners: docs.length,
    active,
    lessons,
    courses: COURSES.map((x) => {
      const s = per.get(x.id)!;
      return { id: x.id, title: x.title, path: x.pathTitle, level: x.level, lessons: x.lessons.length, ...s, avgBest: s.examTaken ? s.bestSum / s.examTaken : null };
    }),
    paths: PATHS.map((p) => ({ id: p.id, title: p.title, courses: p.courses.length, certificates: certs.find((x) => x._id === p.id)?.n ?? 0 })),
  };
}

/* ------------------------------------------------------------------ */
/* Certificates, messages, errors                                      */
/* ------------------------------------------------------------------ */

export async function listCertificatesAdmin(opts: { q: string; page: number }) {
  const c = await cols();
  const q = opts.q.trim().slice(0, 100);
  const filter: Filter<CertificateDoc> = q ? { $or: [{ _id: contains(q.toUpperCase().replace(/\s+/g, "")) }, { name: contains(q) }, { pathTitle: contains(q) }] } as Filter<CertificateDoc> : {};
  const page = Math.max(1, opts.page);
  const [docs, total] = await Promise.all([
    c.certs.find(filter).sort({ issuedAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    c.certs.countDocuments(filter),
  ]);
  const users = await c.users.find({ _id: { $in: docs.map((d) => d.userId) } }, { projection: { email: 1 } }).toArray();
  return {
    rows: docs.map((d) => ({
      code: d._id,
      userId: d.userId.toHexString(),
      email: users.find((u) => u._id.equals(d.userId))?.email ?? null,
      name: d.name,
      pathTitle: d.pathTitle,
      completedAt: d.completedAt,
      issuedAt: d.issuedAt.toISOString(),
      revokedAt: iso(d.revokedAt),
      revokedReason: d.revokedReason ?? null,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listMessages(opts: { status: "open" | "handled" | "all"; page: number }) {
  const c = await cols();
  const filter: Filter<ContactDoc> = opts.status === "all" ? {} : { handled: opts.status === "handled" };
  const page = Math.max(1, opts.page);
  const [docs, total] = await Promise.all([
    c.contact.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    c.contact.countDocuments(filter),
  ]);
  return {
    rows: docs.map((m) => ({
      id: m._id.toHexString(),
      name: m.name,
      email: m.email,
      organisation: m.organisation ?? "",
      teamSize: m.teamSize ?? "",
      topic: m.topic,
      message: m.message,
      userId: m.userId,
      createdAt: m.createdAt.toISOString(),
      handled: m.handled,
      handledAt: iso(m.handledAt),
      handledBy: m.handledBy ?? null,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function listErrors(days: number) {
  const c = await cols();
  const docs = await c.errors.find({ lastAt: { $gte: new Date(Date.now() - days * DAY) } }).sort({ lastAt: -1 }).limit(200).toArray();
  return docs.map((e) => ({ id: e._id, source: e.source, kind: e.kind, path: e.path, message: e.message, stack: e.stack, digest: e.digest, count: e.count, firstAt: e.firstAt.toISOString(), lastAt: e.lastAt.toISOString() }));
}

/** Does this workspace exist (for actions, which then work on it by id)? */
export async function workspaceName(id: ObjectId) {
  const c = await cols();
  return (await c.ws.findOne({ _id: id }, { projection: { name: 1 } }))?.name ?? null;
}
