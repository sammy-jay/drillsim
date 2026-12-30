import "server-only";
import { MongoClient, type Db } from "mongodb";

const globalWithMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>;
  mongoIndexesPromise?: Promise<void>;
};

export function isDatabaseConfigured() {
  return Boolean(process.env.MONGODB_URI);
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex({ stripeCustomerId: 1 }, { sparse: true }),
    db.collection("users").createIndex({ paystackCustomerCode: 1 }, { sparse: true }),
    db.collection("userData").createIndex({ userId: 1, key: 1 }, { unique: true }),
    // Failed-login counters expire on their own.
    db.collection("loginAttempts").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    // Rate-limit windows and one-time email links expire on their own.
    db.collection("rateLimits").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("emailTokens").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("emailTokens").createIndex({ userId: 1, kind: 1 }),
    // Error log: repeats share an entry, which goes after 30 quiet days.
    db.collection("errorLog").createIndex({ lastAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }),
    // Verifiable certificates: one per user and learning path.
    db.collection("certificates").createIndex({ userId: 1, pathId: 1 }, { unique: true }),
    // Contact-form messages, newest first; kept for two years.
    db.collection("contactRequests").createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 730 }),
    // Processed webhook event ids, kept for 30 days to make webhooks idempotent.
    db.collection("billingEvents").createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }),
    // Company workspaces.
    db.collection("workspaceMembers").createIndex({ workspaceId: 1, userId: 1 }, { unique: true }),
    db.collection("workspaceMembers").createIndex({ userId: 1 }),
    db.collection("workspaceInvites").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("workspaceInvites").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("workspaceWells").createIndex({ workspaceId: 1, updatedAt: -1 }),
    db.collection("workspaceActivity").createIndex({ workspaceId: 1, at: -1 }),
    db.collection("workspaceActivity").createIndex({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 }),
    db.collection("workspaceResults").createIndex({ workspaceId: 1, at: -1 }),
    db.collection("workspaceResults").createIndex({ workspaceId: 1, userId: 1, at: -1 }),
    // Admin dashboard: people sorted by sign-up and activity; the audit log, kept for two years.
    db.collection("users").createIndex({ createdAt: -1 }),
    db.collection("users").createIndex({ lastSeenAt: -1 }),
    db.collection("workspaceResults").createIndex({ userId: 1, at: -1 }),
    db.collection("adminAudit").createIndex({ at: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 730 }),
    db.collection("adminAudit").createIndex({ targetId: 1, at: -1 }),
  ]);
}

/** Shared MongoDB database handle. Throws if MONGODB_URI is missing. */
export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured.");

  globalWithMongo.mongoClientPromise ??= new MongoClient(uri).connect();
  const client = await globalWithMongo.mongoClientPromise;
  const db = client.db(process.env.MONGODB_DB || "drillsim");
  globalWithMongo.mongoIndexesPromise ??= ensureIndexes(db).catch((error) => {
    globalWithMongo.mongoIndexesPromise = undefined;
    throw error;
  });
  await globalWithMongo.mongoIndexesPromise;
  return db;
}
