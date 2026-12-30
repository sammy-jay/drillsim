"use client";

import Link from "next/link";
import { useState } from "react";
import { Building2 } from "lucide-react";
import { FeatureList } from "./PricingCards";
import { TEAM_BANDS, TEAM_FEATURES, TEAM_MIN_SEATS, formatPrice, teamQuote, type Currency } from "@/lib/billing/plans";

/** Team licence bands and a seat calculator, in the visitor's billing currency. */
export function TeamPricing({ currency }: { currency: Currency }) {
  const [seats, setSeats] = useState(25);
  const q = teamQuote(seats, currency);
  return (
    <div id="team-licence" className="surface-3d mx-auto mt-4 grid max-w-[880px] scroll-mt-24 gap-6 rounded-2xl border border-line p-6 md:grid-cols-[1.1fr_0.9fr]">
      <div>
        <div className="flex items-center gap-2.5">
          <span className="icon-3d size-10 shrink-0">
            <Building2 size={18} strokeWidth={1.8} />
          </span>
          <div>
            <h3 className="text-[16px] font-semibold text-ink">Team licence</h3>
            <p className="text-[12.5px] text-ink-3">For companies, colleges and training providers · from {TEAM_MIN_SEATS} seats</p>
          </div>
        </div>
        <table className="mt-5 w-full text-[13px]">
          <thead className="text-left text-[11.5px] text-ink-3">
            <tr className="border-b border-line">
              <th className="py-1.5 font-medium">Seats</th>
              <th className="py-1.5 text-right font-medium">Per seat, per year</th>
            </tr>
          </thead>
          <tbody>
            {TEAM_BANDS.map((b) => (
              <tr key={b.from} className="border-b border-line">
                <td className="py-2 text-ink-2">{b.to ? `${b.from}–${b.to}` : `${b.from}+`}</td>
                <td className="num py-2 text-right font-semibold text-ink">{formatPrice(b.perSeat[currency], currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-5">
          <FeatureList items={TEAM_FEATURES} accent />
        </div>
      </div>

      <div className="flex flex-col rounded-xl border border-line bg-panel-2/60 p-5">
        <label htmlFor="team-seats" className="text-[12.5px] font-medium text-ink-2">
          How many people?
        </label>
        <div className="mt-2 flex items-center gap-3">
          <input
            id="team-seats"
            type="range"
            min={TEAM_MIN_SEATS}
            max={300}
            value={Math.min(seats, 300)}
            onChange={(e) => setSeats(Number(e.target.value))}
            className="min-w-0 flex-1 accent-[var(--accent)]"
          />
          <input
            type="number"
            min={TEAM_MIN_SEATS}
            max={5000}
            value={seats}
            onChange={(e) => setSeats(Math.max(1, Math.min(5000, Number(e.target.value) || TEAM_MIN_SEATS)))}
            aria-label="Number of seats"
            className="num h-9 w-20 rounded-lg border border-line bg-panel px-2 text-right text-[14px] text-ink"
          />
        </div>
        {q.custom ? (
          <p className="mt-5 flex-1 text-[14px] leading-relaxed text-ink-2">For more than 500 people we agree a price with you. Tell us about your team.</p>
        ) : (
          <div className="mt-5 flex-1">
            <div className="flex items-baseline gap-1.5">
              <span className="num text-[32px] font-semibold leading-none tracking-tight text-ink">{formatPrice(q.total, currency)}</span>
              <span className="text-[13px] text-ink-3">/ year</span>
            </div>
            <p className="mt-2 text-[13px] text-ink-2">
              {q.seats} seats at {formatPrice(q.perSeat, currency)} each
              {q.savingPct > 0 && <> · {q.savingPct}% less than individual Pro</>}
            </p>
            {seats < TEAM_MIN_SEATS && <p className="mt-1 text-[12px] text-ink-3">Team licences start at {TEAM_MIN_SEATS} seats.</p>}
          </div>
        )}
        <Link
          href={`/contact?topic=team&seats=${q.seats}`}
          className="btn-3d mt-5 inline-flex h-10 items-center justify-center rounded-lg text-[14px] font-semibold"
        >
          Get a quote
        </Link>
        <p className="mt-2 text-center text-[11.5px] text-ink-3">List prices, before any VAT or sales tax.</p>
      </div>
    </div>
  );
}
