"use client";

import Link from "next/link";
import { useState } from "react";
import { Award, Check, Lock, Pencil, Printer } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { cn } from "@/components/ui/Panel";
import { LogoMark } from "@/components/shell/Logo";
import { PATHS } from "@/lib/learn/catalog";
import { examPassed, pathProgress, useLearn } from "@/lib/learn/progress";
import { Crumbs } from "./CourseView";
import { Bar, PathIcon } from "./ui";

function credential(name: string, path: string, date: string) {
  let h = 2166136261;
  for (const ch of `${name}|${path}|${date}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const s = (h >>> 0).toString(36).toUpperCase().padStart(7, "0");
  return `DS-${s.slice(0, 4)}-${s.slice(4)}`;
}

export function Certificates() {
  const { state, setName } = useLearn();
  const [printing, setPrinting] = useState<string | null>(null);
  const name = state.name.trim();

  return (
    <div>
      <div className="print:hidden">
        <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { label: "Certificates" }]} />
        <h1 className="text-[30px] font-semibold tracking-tight text-ink">Certificates</h1>
        <p className="mt-1 max-w-2xl text-[14.5px] text-ink-2">
          Pass every course exam in a learning path (80 % or higher) to earn its certificate of completion. Certificates use the name below.
        </p>
        <label className="mt-4 flex max-w-sm items-center gap-2 rounded-lg border border-line bg-panel px-3">
          <Pencil size={14} className="text-ink-3" />
          <input
            value={state.name}
            onChange={(e) => setName(e.target.value.slice(0, 60))}
            placeholder="Name to print on certificates"
            aria-label="Name for certificates"
            className="h-10 w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-3"
          />
        </label>
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2 print:block">
        {PATHS.map((p) => {
          const pp = pathProgress(state, p.id);
          const dates = p.courses.map((c) => state.exams[c.id]?.at ?? "").filter(Boolean).sort();
          const date = dates[dates.length - 1] ?? "";
          if (!pp.complete) {
            return (
              <div key={p.id} className="rounded-2xl border border-dashed border-line-strong bg-panel p-5 print:hidden">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-lg bg-panel-2 text-ink-3">
                    <Lock size={17} />
                  </span>
                  <div>
                    <div className="text-[15px] font-semibold text-ink">{p.title}</div>
                    <div className="text-[12.5px] text-ink-3">
                      {pp.exams} of {p.courses.length} course exams passed
                    </div>
                  </div>
                </div>
                <Bar pct={pp.exams / p.courses.length} className="mt-4" />
                <ul className="mt-3 flex flex-col gap-1">
                  {p.courses.map((c) => (
                    <li key={c.id} className="flex items-center justify-between text-[12.5px]">
                      <Link href={`/learn/${c.id}`} className="text-ink-2 hover:text-accent">
                        {c.title}
                      </Link>
                      {examPassed(state, c.id) ? <Check size={14} className="text-good-ink" /> : <span className="text-ink-3">exam pending</span>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          }
          return (
            <div key={p.id} className={cn("print:break-after-page", printing && printing !== p.id && "print:hidden")}>
              <div className="relative overflow-hidden rounded-2xl border-[3px] border-double border-accent bg-panel p-8 text-center shadow-lg print:shadow-none">
                <div className="pointer-events-none absolute inset-3 rounded-xl border border-accent-line" />
                <div className="relative">
                  <div className="flex justify-center">
                    <LogoMark size={40} />
                  </div>
                  <div className="mt-3 text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-3">DrillSim Learning Center</div>
                  <div className="mt-4 text-[26px] font-semibold tracking-tight text-ink" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
                    Certificate of Completion
                  </div>
                  <div className="mt-4 text-[13px] text-ink-3">This certifies that</div>
                  <div className="mt-1 text-[28px] font-semibold text-accent" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
                    {name || "Your Name"}
                  </div>
                  <div className="mt-2 text-[13px] text-ink-3">has completed the learning path</div>
                  <div className="mt-1 flex items-center justify-center gap-2 text-[19px] font-semibold text-ink">
                    <PathIcon icon={p.icon} size={18} className="text-accent" /> {p.title}
                  </div>
                  <div className="mx-auto mt-3 max-w-md text-[12.5px] text-ink-2">
                    {p.courses.map((c) => c.title).join(" · ")}
                  </div>
                  <div className="num mt-6 flex justify-center gap-10 text-[11.5px] text-ink-3">
                    <div>
                      <div className="text-[13px] font-semibold text-ink">{date || "—"}</div>
                      Date
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-ink">{credential(name, p.id, date)}</div>
                      Credential ID
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-2 flex justify-end print:hidden">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setPrinting(p.id);
                    setTimeout(() => window.print(), 60);
                  }}
                >
                  <Printer size={14} /> Print / save PDF
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      {PATHS.every((p) => !pathProgress(state, p.id).complete) && (
        <div className="mt-6 flex items-center gap-3 rounded-xl border border-line bg-panel surface-3d px-5 py-4 text-[13.5px] text-ink-2 print:hidden">
          <Award size={18} className="text-accent" />
          No certificates yet — start with the Industry Foundations path, it has a single course.
        </div>
      )}
    </div>
  );
}
