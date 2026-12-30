import fs from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";
import { E2E_DB, OUTBOX } from "../../playwright.config";

/** Empties the e2e database and the email outbox before a run. Refuses any other database. */
export default async function globalSetup() {
  if (!E2E_DB.endsWith("_e2e")) throw new Error(`Refusing to wipe ${E2E_DB}`);
  const client = await new MongoClient(process.env.E2E_MONGODB_URI!).connect();
  try {
    await client.db(E2E_DB).dropDatabase();
  } finally {
    await client.close();
  }
  fs.mkdirSync(path.dirname(OUTBOX), { recursive: true });
  fs.writeFileSync(OUTBOX, "");
}
