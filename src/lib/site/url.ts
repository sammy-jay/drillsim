/**
 * The public origin from APP_URL, or null when it is unset or not a valid http(s) URL.
 * Used for absolute metadata URLs (social previews, sitemap). Payment redirects use getBaseUrl.
 */
export function siteUrl(): URL | null {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
}
