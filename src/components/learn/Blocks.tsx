"use client";

import { AlertTriangle, BookOpenText, CircleSlash, HardHat, KeyRound, Lightbulb } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import type { Block } from "@/lib/learn/types";
import { Figure } from "./figures";
import { InlineCheck } from "./Quiz";
import { Rich } from "./Rich";

const TONES = {
  field: { icon: HardHat, cls: "border-[color-mix(in_oklab,var(--series-1)_40%,transparent)] bg-[color-mix(in_oklab,var(--series-1)_8%,transparent)]", ink: "text-[var(--series-1)]" },
  tip: { icon: Lightbulb, cls: "border-[color-mix(in_oklab,var(--series-3)_40%,transparent)] bg-[color-mix(in_oklab,var(--series-3)_8%,transparent)]", ink: "text-[var(--series-3)]" },
  warn: { icon: AlertTriangle, cls: "border-[color-mix(in_oklab,var(--warning)_45%,transparent)] bg-[color-mix(in_oklab,var(--warning)_10%,transparent)]", ink: "text-warning-ink" },
  key: { icon: KeyRound, cls: "border-accent-line bg-accent-soft", ink: "text-accent" },
  mistake: { icon: CircleSlash, cls: "border-[color-mix(in_oklab,var(--critical)_40%,transparent)] bg-[color-mix(in_oklab,var(--critical)_7%,transparent)]", ink: "text-critical-ink" },
} as const;

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="text-[15.5px] leading-[1.75] text-ink-2">
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            return (
              <p key={i} className="my-4">
                <Rich text={b.text} />
              </p>
            );
          case "h":
            return (
              <h3 key={i} className="mb-2 mt-8 text-[19px] font-semibold tracking-tight text-ink">
                {b.text}
              </h3>
            );
          case "list": {
            const L = b.ordered ? "ol" : "ul";
            return (
              <L key={i} className={cn("my-4 flex flex-col gap-1.5 pl-1", b.ordered ? "[counter-reset:item]" : "")}>
                {b.items.map((it, k) => (
                  <li key={k} className="flex gap-3">
                    {b.ordered ? (
                      <span className="num mt-[3px] grid size-[22px] shrink-0 place-items-center rounded-md bg-panel-3 text-[11.5px] font-semibold text-ink-2">{k + 1}</span>
                    ) : (
                      <span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-accent" />
                    )}
                    <span>
                      <Rich text={it} />
                    </span>
                  </li>
                ))}
              </L>
            );
          }
          case "eq":
            return (
              <div key={i} className="my-5 overflow-hidden rounded-xl border border-line bg-panel-2">
                <div className="num overflow-x-auto px-5 py-4 text-center text-[16.5px] font-medium tracking-tight text-ink">{b.eq}</div>
                {(b.where || b.note) && (
                  <div className="border-t border-line px-5 py-3 text-[13px] leading-relaxed">
                    {b.where && (
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                        {b.where.map(([s, d]) => (
                          <div key={s} className="contents">
                            <dt className="num font-semibold text-ink">{s}</dt>
                            <dd className="text-ink-2">{d}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    {b.note && <p className={cn("text-ink-3", b.where && "mt-2")}>{b.note}</p>}
                  </div>
                )}
              </div>
            );
          case "example":
            return (
              <div key={i} className="my-6 overflow-hidden rounded-xl border border-line">
                <div className="flex items-center gap-2 border-b border-line bg-panel-2 px-4 py-2.5">
                  <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent-ink">Worked example</span>
                  <span className="text-[14px] font-semibold text-ink">{b.title}</span>
                </div>
                <div className="grid gap-4 px-4 py-4 text-[14px] sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">Given</div>
                    <ul className="flex flex-col gap-1">
                      {b.given.map((g, k) => (
                        <li key={k} className="num text-[13.5px] text-ink">
                          {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">Solution</div>
                    <ol className="flex flex-col gap-1">
                      {b.steps.map((s, k) => (
                        <li key={k} className="num flex gap-2 text-[13.5px] text-ink-2">
                          <span className="text-ink-3">{k + 1}.</span>
                          {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
                <div className="border-t border-line bg-accent-soft px-4 py-2.5 text-[14px] font-medium text-ink">{b.answer}</div>
              </div>
            );
          case "callout": {
            const t = TONES[b.tone];
            const Icon = t.icon;
            return (
              <div key={i} className={cn("my-5 flex gap-3 rounded-xl border px-4 py-3.5", t.cls)}>
                <Icon size={17} className={cn("mt-1 shrink-0", t.ink)} />
                <div className="text-[14.5px] leading-relaxed">
                  {b.title && <div className={cn("mb-0.5 font-semibold", t.ink)}>{b.title}</div>}
                  <span className="text-ink-2">
                    <Rich text={b.text} />
                  </span>
                </div>
              </div>
            );
          }
          case "table":
            return (
              <div key={i} className="my-5">
                <div className="scroll-thin overflow-x-auto rounded-xl border border-line">
                  <table className="w-full min-w-[480px] text-[13.5px]">
                    <thead className="bg-panel-2">
                      <tr>
                        {b.head.map((hd) => (
                          <th key={hd} className="border-b border-line px-3.5 py-2.5 text-left font-semibold text-ink">
                            {hd}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {b.rows.map((r, k) => (
                        <tr key={k} className="border-b border-line last:border-0">
                          {r.map((c, j) => (
                            <td key={j} className={cn("px-3.5 py-2.5 align-top leading-snug", j === 0 ? "font-medium text-ink" : "text-ink-2")}>
                              <Rich text={c} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {b.caption && <p className="mt-1.5 text-[12px] text-ink-3">{b.caption}</p>}
              </div>
            );
          case "terms":
            return (
              <div key={i} className="my-6 rounded-xl border border-line bg-panel surface-3d">
                <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-3">
                  <BookOpenText size={14} className="text-accent" /> Words to know
                </div>
                <dl className="divide-y divide-line">
                  {b.items.map(([term, def]) => (
                    <div key={term} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                      <dt className="text-[14px] font-semibold text-ink">{term}</dt>
                      <dd className="text-[14px] leading-relaxed text-ink-2">
                        <Rich text={def} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            );
          case "figure":
            return <Figure key={i} id={b.fig} caption={b.caption} />;
          case "check":
            return <InlineCheck key={i} q={b.q} />;
        }
      })}
    </div>
  );
}
