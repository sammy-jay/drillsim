import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site/url";

/** The public pages. Everything else sits behind sign-in. Empty until APP_URL is set. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  if (!base) return [];
  return [
    { url: new URL("/", base).toString(), changeFrequency: "weekly", priority: 1 },
    { url: new URL("/pricing", base).toString(), changeFrequency: "monthly", priority: 0.8 },
    { url: new URL("/demo", base).toString(), changeFrequency: "monthly", priority: 0.7 },
    { url: new URL("/for-training-managers", base).toString(), changeFrequency: "monthly", priority: 0.7 },
    { url: new URL("/contact", base).toString(), changeFrequency: "yearly", priority: 0.5 },
  ];
}
