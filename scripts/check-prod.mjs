#!/usr/bin/env node
/*
 * Checks the production settings before a launch or deploy. Prints what is missing or looks
 * wrong, never the values themselves.
 *
 *   npm run check:prod              checks .env
 *   npm run check:prod -- --env-only   checks only the process environment (e.g. on the host)
 */
import { loadEnv } from "./env.mjs";

if (!process.argv.includes("--env-only")) loadEnv();
const env = process.env;
const set = (k) => Boolean(env[k] && env[k].trim());
const results = [];
const check = (level, ok, text) => results.push({ level: ok ? "ok" : level, text });

check("fail", set("MONGODB_URI"), "MONGODB_URI is set");
check("fail", (env.SESSION_SECRET ?? "").length >= 32, "SESSION_SECRET is at least 32 characters");
check("warn", (env.SESSION_SECRET ?? "").length >= 48, "SESSION_SECRET is long (48+ characters recommended)");
check("fail", /^https:\/\/[^/]+/.test(env.APP_URL ?? ""), "APP_URL is an https:// address (used for links in emails, payments and social previews)");
check("fail", env.PAYWALL_ENABLED === "true" || env.PAYWALL_ENABLED === "false", "PAYWALL_ENABLED is decided (true locks Pro content; false leaves it open)");
check("warn", env.PAYWALL_ENABLED === "true", "PAYWALL_ENABLED is true (Pro content is locked for free users)");

const stripe = set("STRIPE_SECRET_KEY");
check("warn", stripe, "Stripe is configured (international card payments)");
if (stripe) {
  check("fail", env.STRIPE_SECRET_KEY.startsWith("sk_live_") || env.STRIPE_SECRET_KEY.startsWith("rk_live_"), "Stripe uses a live key, not a test key");
  check("fail", set("STRIPE_WEBHOOK_SECRET"), "STRIPE_WEBHOOK_SECRET is set");
  check("fail", set("STRIPE_PRICE_PRO_MONTHLY") && set("STRIPE_PRICE_PRO_YEARLY"), "Stripe monthly and yearly price ids are set");
}
const paystack = set("PAYSTACK_SECRET_KEY");
check("warn", paystack, "Paystack is configured (Nigeria, naira)");
if (paystack) {
  check("fail", env.PAYSTACK_SECRET_KEY.startsWith("sk_live_"), "Paystack uses a live key, not a test key");
  check("fail", set("PAYSTACK_PLAN_PRO_MONTHLY") && set("PAYSTACK_PLAN_PRO_YEARLY"), "Paystack monthly and yearly plan codes are set");
}

check("fail", set("RESEND_API_KEY") && set("EMAIL_FROM"), "Email is configured (RESEND_API_KEY and EMAIL_FROM)");
check("warn", /@/.test(env.EMAIL_FROM ?? "") && !/gmail|yahoo|outlook|hotmail/i.test(env.EMAIL_FROM ?? ""), "EMAIL_FROM is on your own domain");
check("fail", set("CONTACT_EMAIL"), "CONTACT_EMAIL is set (contact form and legal pages)");
check("warn", set("COMPANY_LEGAL_NAME"), "COMPANY_LEGAL_NAME is set (legal pages)");
check("warn", set("COMPANY_ADDRESS"), "COMPANY_ADDRESS is set (legal pages)");
check("warn", set("NEXT_PUBLIC_PLAUSIBLE_DOMAIN"), "Analytics is configured (NEXT_PUBLIC_PLAUSIBLE_DOMAIN), optional");
const admins = (env.ADMIN_EMAILS ?? "").split(/[,\s]+/).filter(Boolean);
check("warn", admins.length > 0, "ADMIN_EMAILS lists at least one admin (for the /admin dashboard)");
check("fail", admins.every((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a)), "ADMIN_EMAILS holds only email addresses");
check("fail", (env.EMAIL_VERIFICATION ?? "").trim().toLowerCase() !== "off", "EMAIL_VERIFICATION is not off (accounts must confirm their email)");
check("fail", !set("DEV_COUNTRY"), "DEV_COUNTRY is not set (it overrides the billing country)");

const icon = { ok: "  ok  ", warn: " warn ", fail: " FAIL " };
for (const r of results) console.log(`[${icon[r.level]}] ${r.text}`);
const fails = results.filter((r) => r.level === "fail").length;
const warns = results.filter((r) => r.level === "warn").length;
console.log(`\n${fails} to fix, ${warns} to review.`);
process.exit(fails ? 1 : 0);
