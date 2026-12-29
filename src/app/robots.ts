import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site/url";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: { userAgent: "*", allow: ["/", "/pricing", "/demo"], disallow: ["/api/"] },
    ...(base ? { sitemap: new URL("/sitemap.xml", base).toString() } : {}),
  };
}
