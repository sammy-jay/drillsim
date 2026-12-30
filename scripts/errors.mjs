#!/usr/bin/env node
/*
 * Recent errors from the app's error log (server and browser), most recent first.
 *
 *   npm run errors              last 7 days
 *   npm run errors -- 30        last 30 days
 *   npm run errors -- 7 --stack with stack traces
 */
import { MongoClient } from "mongodb";
import { loadEnv } from "./env.mjs";

loadEnv();
const args = process.argv.slice(2);
const days = Number(args.find((a) => /^\d+$/.test(a)) ?? 7);
const withStack = args.includes("--stack");
if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is not set.");
  process.exit(1);
}
const client = await new MongoClient(process.env.MONGODB_URI).connect();
try {
  const since = new Date(Date.now() - days * 86_400_000);
  const list = await client.db(process.env.MONGODB_DB || "drillsim").collection("errorLog").find({ lastAt: { $gte: since } }).sort({ lastAt: -1 }).limit(100).toArray();
  if (!list.length) console.log(`No errors in the last ${days} day${days === 1 ? "" : "s"}.`);
  for (const e of list) {
    console.log(`\n${e.lastAt.toISOString().slice(0, 16).replace("T", " ")}  ×${e.count}  ${e.source}/${e.kind}  ${e.path || "(no path)"}`);
    console.log(`  ${e.message}${e.digest ? `  [digest ${e.digest}]` : ""}`);
    if (withStack && e.stack) console.log(e.stack.split("\n").slice(0, 12).map((l) => `    ${l}`).join("\n"));
  }
} finally {
  await client.close();
}
