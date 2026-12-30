import Link from "next/link";
import Form from "next/form";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { cn } from "@/components/ui/Panel";

/*
 * Small building blocks for the admin pages: dates, search, filters, paging and plain form
 * fields. Nothing here holds state, so pages render them on the server.
 */

/** The request time, for "2 h ago" labels (a Server Component renders once per request). */
export const requestTime = async () => Date.now();

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "—";

export const fmtDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"
    : "—";

export function ago(iso: string | null | undefined, now: number) {
  if (!iso) return "never";
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return fmtDate(iso);
}

export const num = (n: number) => n.toLocaleString("en-US");

export const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

/** A YYYY-MM-DD date `days` from now, for date inputs. */
export const dateIn = (now: number, days: number) => new Date(now + days * 86400000).toISOString().slice(0, 10);

/** First value of a search param. */
export const param = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export const pageParam = (v: string | string[] | undefined) => Math.max(1, Math.min(10_000, Number.parseInt(param(v), 10) || 1));

function href(base: string, params: Record<string, string>) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => Boolean(v)));
  const s = qs.toString();
  return s ? `${base}?${s}` : base;
}

export function SearchBox({ action, q, placeholder, hidden = {} }: { action: string; q: string; placeholder: string; hidden?: Record<string, string> }) {
  return (
    <Form action={action} className="well-3d flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 focus-within:border-accent sm:max-w-md">
      <Search size={15} className="shrink-0 text-ink-3" aria-hidden />
      <input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-3" />
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
    </Form>
  );
}

/** Filter links; the `fallback` option (the page's default) links without the parameter. */
export function FilterChips({
  base,
  current,
  options,
  keep = {},
  name = "filter",
  fallback = "all",
}: {
  base: string;
  current: string;
  options: readonly { id: string; label: string }[];
  keep?: Record<string, string>;
  name?: string;
  fallback?: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="list" aria-label="Filter">
      {options.map((o) => {
        const active = o.id === current;
        return (
          <Link
            key={o.id}
            role="listitem"
            href={href(base, { ...keep, [name]: o.id === fallback ? "" : o.id })}
            aria-current={active ? "true" : undefined}
            className={cn(
              "rounded-md px-2.5 py-1 text-[12.5px] ring-1 ring-inset transition",
              active ? "bg-accent-soft font-medium text-ink ring-accent-line" : "text-ink-2 ring-line hover:bg-panel-2 hover:text-ink",
            )}
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}

export function Pager({ base, page, pages, total, keep = {} }: { base: string; page: number; pages: number; total: number; keep?: Record<string, string> }) {
  const link = "inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[12.5px] ring-1 ring-inset ring-line transition hover:bg-panel-2";
  return (
    <div className="mt-3 flex items-center justify-between gap-3 text-[12.5px] text-ink-3">
      <span>
        {num(total)} result{total === 1 ? "" : "s"}
        {pages > 1 && ` · page ${page} of ${pages}`}
      </span>
      {pages > 1 && (
        <span className="flex gap-1.5">
          {page > 1 ? (
            <Link className={link} href={href(base, { ...keep, page: page - 1 > 1 ? String(page - 1) : "" })}>
              <ChevronLeft size={14} /> Previous
            </Link>
          ) : null}
          {page < pages ? (
            <Link className={link} href={href(base, { ...keep, page: String(page + 1) })}>
              Next <ChevronRight size={14} />
            </Link>
          ) : null}
        </span>
      )}
    </div>
  );
}

const fieldBox =
  "well-3d h-9 w-full min-w-0 rounded-lg border border-line bg-panel-2 px-3 text-[13.5px] text-ink outline-none transition hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-[var(--focus)]";

export function Field({
  label,
  name,
  type = "text",
  defaultValue,
  placeholder,
  min,
  max,
  required = true,
  className,
}: {
  label: string;
  name: string;
  type?: "text" | "email" | "date" | "number";
  defaultValue?: string;
  placeholder?: string;
  min?: string;
  max?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1 block text-[12px] font-medium text-ink-2">{label}</span>
      <input name={name} type={type} defaultValue={defaultValue} placeholder={placeholder} min={min} max={max} required={required} autoComplete="off" className={fieldBox} />
    </label>
  );
}

/** A labelled row in a detail card. */
export function Row({ k, children }: { k: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-dashed border-line py-1.5 text-[13px] last:border-0">
      <span className="shrink-0 text-ink-3">{k}</span>
      <span className="min-w-0 break-words text-right text-ink">{children}</span>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-[13px] text-ink-3">{children}</p>;
}

export function AdminTitle({ title, description, actions, back }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-5">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-ink-3 hover:text-ink">
          <ChevronLeft size={14} /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-ink sm:text-[24px]">{title}</h1>
          {description && <p className="mt-1 text-[13.5px] text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export const cellLink = "font-medium text-ink underline-offset-2 hover:text-accent hover:underline";
