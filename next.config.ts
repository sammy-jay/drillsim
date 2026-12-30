import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// HTTPS-only rules apply when the site is served over HTTPS; a local `next start` on http keeps working.
const isHttps = !isDev && (process.env.APP_URL ?? "").trim().startsWith("https://");

/** Optional privacy-friendly analytics (Plausible), when NEXT_PUBLIC_PLAUSIBLE_DOMAIN is set. */
const analytics = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ? (process.env.NEXT_PUBLIC_PLAUSIBLE_HOST || "https://plausible.io") : "";

/*
 * Content Security Policy without nonces: the app uses partial prerendering, which nonces would
 * disable. Scripts and styles may only come from this site (Next's inline bootstrap needs
 * 'unsafe-inline'); nothing may frame the site, plugins are off, and forms may only post here or
 * to the payment providers' checkout pages.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${analytics ? ` ${analytics}` : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}${analytics ? ` ${analytics}` : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com https://billing.stripe.com https://checkout.paystack.com",
  "frame-ancestors 'none'",
  ...(isHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isHttps ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }] : []),
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
