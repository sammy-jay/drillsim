import "server-only";
import { headers } from "next/headers";
import { isCountryCode } from "./countries";

/*
 * Best-effort visitor country from the hosting platform's geo header.
 * Vercel, Cloudflare and CloudFront each set one. Locally none exist, so DEV_COUNTRY
 * (e.g. "NG") can be set in .env.local to test the Paystack flow.
 */
const GEO_HEADERS = ["x-vercel-ip-country", "cf-ipcountry", "cloudfront-viewer-country", "x-country-code"];

export async function getRequestCountry(): Promise<string | null> {
  const h = await headers();
  for (const name of GEO_HEADERS) {
    const value = h.get(name)?.toUpperCase();
    if (isCountryCode(value)) return value;
  }
  const dev = process.env.DEV_COUNTRY?.toUpperCase();
  return isCountryCode(dev) ? dev : null;
}

/** Absolute origin for redirect URLs sent to payment providers. */
export async function getBaseUrl(): Promise<string> {
  const configured = process.env.APP_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}
