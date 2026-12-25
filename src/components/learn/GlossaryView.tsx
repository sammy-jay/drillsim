"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search, SquareStack } from "lucide-react";
import { getCourse } from "@/lib/learn/catalog";
import { GLOSSARY, termId } from "@/lib/learn/glossary";
import { Crumbs } from "./CourseView";

export function GlossaryView() {
  const [q, setQ] = useState("");
  const terms = useMemo(() => {
    const s = q.trim().toLowerCase();
    return [...GLOSSARY]
      .filter((t) => !s || `${t.term} ${t.def}`.toLowerCase().includes(s))
      .sort((a, b) => a.term.localeCompare(b.term));
  }, [q]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof terms>();
    terms.forEach((t) => {
      const k = /[a-z]/i.test(t.term[0]) ? t.term[0].toUpperCase() : "#";
      m.set(k, [...(m.get(k) ?? []), t]);
    });
    return [...m.entries()];
  }, [terms]);

  return (
    <div>
      <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { label: "Glossary" }]} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold tracking-tight text-ink">Glossary</h1>
          <p className="mt-1 text-[14.5px] text-ink-2">
            {GLOSSARY.length} terms you will meet on the rig and in well programmes. Each links to the course that teaches it.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="relative">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search terms…"
              aria-label="Search glossary"
              className="h-10 w-[260px] rounded-lg border border-line bg-panel pl-8 pr-3 text-[13.5px] text-ink outline-none placeholder:text-ink-3 focus:border-accent"
            />
          </label>
          <Link href="/learn/flashcards" className="inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[13.5px] font-semibold text-accent-ink hover:brightness-110">
            <SquareStack size={15} /> Study as flashcards
          </Link>
        </div>
      </div>

      <div className="sticky top-14 z-10 my-5 flex flex-wrap gap-1 rounded-xl border border-line bg-panel/90 p-2 backdrop-blur lg:top-2">
        {groups.map(([l]) => (
          <a key={l} href={`#g-${l}`} className="num grid size-8 place-items-center rounded-md text-[13px] font-semibold text-ink-2 hover:bg-accent-soft hover:text-accent">
            {l}
          </a>
        ))}
      </div>

      {terms.length === 0 ? (
        <p className="py-16 text-center text-[14px] text-ink-3">No terms match “{q}”.</p>
      ) : (
        <div className="flex flex-col gap-8">
          {groups.map(([l, list]) => (
            <section key={l} id={`g-${l}`} className="scroll-mt-32">
              <h2 className="num mb-3 text-[22px] font-semibold text-accent">{l}</h2>
              <dl className="grid gap-2.5 md:grid-cols-2">
                {list.map((t) => {
                  const c = getCourse(t.course);
                  return (
                    <div key={termId(t)} id={termId(t)} className="rounded-xl border border-line bg-panel surface-3d px-4 py-3">
                      <dt className="text-[15px] font-semibold text-ink">{t.term}</dt>
                      <dd className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{t.def}</dd>
                      {c && (
                        <dd className="mt-2">
                          <Link href={`/learn/${c.id}`} className="inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline">
                            {c.title} <ArrowRight size={12} />
                          </Link>
                        </dd>
                      )}
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
