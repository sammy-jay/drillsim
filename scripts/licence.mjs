#!/usr/bin/env node
/*
 * Grant, change, show or end a company workspace's team licence (Pro for its members).
 * Run it after the customer's invoice is paid. Reads MONGODB_URI / MONGODB_DB from .env.
 *
 *   npm run licence -- list                                  workspaces with a licence
 *   npm run licence -- show  <workspaceId>
 *   npm run licence -- grant <workspaceId> <seats> <until YYYY-MM-DD> [invoice reference]
 *   npm run licence -- end   <workspaceId>
 *
 * The workspace id is the last part of its address: /workspace/<workspaceId>.
 */
import { readFileSync } from "node:fs";
import { MongoClient, ObjectId } from "mongodb";

function loadEnv() {
  try {
    for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {
    // No .env file: rely on the environment.
  }
}

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

loadEnv();
const [cmd, id, seatsArg, untilArg, ...refParts] = process.argv.slice(2);
if (!["list", "show", "grant", "end"].includes(cmd)) fail("Usage: npm run licence -- list | show <id> | grant <id> <seats> <YYYY-MM-DD> [reference] | end <id>");
if (!process.env.MONGODB_URI) fail("MONGODB_URI is not set.");

const client = await new MongoClient(process.env.MONGODB_URI).connect();
try {
  const db = client.db(process.env.MONGODB_DB || "drillsim");
  const ws = db.collection("workspaces");
  const members = db.collection("workspaceMembers");
  const fmt = (d) => d.toISOString().slice(0, 10);

  if (cmd === "list") {
    const list = await ws.find({ licence: { $exists: true, $ne: null } }).sort({ "licence.until": 1 }).toArray();
    if (!list.length) console.log("No workspace has a team licence.");
    for (const w of list) {
      const n = await members.countDocuments({ workspaceId: w._id });
      const live = w.licence.until > new Date() ? "active" : "ended";
      console.log(`${w._id}  ${w.name}  ${n}/${w.licence.seats} seats  until ${fmt(w.licence.until)} (${live})  ${w.licence.reference ?? ""}`);
    }
    process.exit(0);
  }

  if (!id || !ObjectId.isValid(id)) fail("Give the workspace id (from the address /workspace/<id>).");
  const _id = new ObjectId(id);
  const doc = await ws.findOne({ _id });
  if (!doc) fail("No workspace with that id.");
  const count = await members.countDocuments({ workspaceId: _id });

  if (cmd === "show") {
    console.log(`${doc.name}: ${count} member${count === 1 ? "" : "s"}`);
    console.log(doc.licence ? `Licence: ${doc.licence.seats} seats until ${fmt(doc.licence.until)} (${doc.licence.reference ?? "no reference"})` : "No team licence.");
  } else if (cmd === "end") {
    await ws.updateOne({ _id }, { $unset: { licence: "" } });
    await db.collection("workspaceActivity").insertOne({ workspaceId: _id, at: new Date(), userId: _id, userName: "DrillSim", text: "ended the team licence" });
    console.log(`Team licence for “${doc.name}” ended.`);
  } else {
    const seats = Number(seatsArg);
    if (!Number.isInteger(seats) || seats < 1 || seats > 1000) fail("Seats must be a whole number from 1 to 1000.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(untilArg ?? "")) fail("Give the end date as YYYY-MM-DD.");
    // Pro lasts to the end of the given day (UTC).
    const until = new Date(`${untilArg}T23:59:59Z`);
    if (Number.isNaN(until.getTime()) || until <= new Date()) fail("The end date must be in the future.");
    const reference = refParts.join(" ").trim() || undefined;
    await ws.updateOne({ _id }, { $set: { licence: { seats, until, reference, grantedAt: new Date() } } });
    await db.collection("workspaceActivity").insertOne({
      workspaceId: _id,
      at: new Date(),
      userId: _id,
      userName: "DrillSim",
      text: `activated a team licence: Pro for ${seats} seat${seats === 1 ? "" : "s"} until ${fmt(until)}`,
    });
    console.log(`“${doc.name}”: Pro for ${seats} seats until ${fmt(until)}. ${Math.min(count, seats)} of ${count} current members are covered.`);
  }
} finally {
  await client.close();
}
