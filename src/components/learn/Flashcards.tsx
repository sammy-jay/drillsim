"use client";

import { useMemo, useState } from "react";
import { Check, Layers3, Repeat2, RotateCcw, Shuffle, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { cn } from "@/components/ui/Panel";
import { COURSES, PATHS } from "@/lib/learn/catalog";
import { GLOSSARY, termId, type Term } from "@/lib/learn/glossary";
import { todayKey, useLearn } from "@/lib/learn/progress";
import { Crumbs } from "./CourseView";

export function Flashcards() {
  const { state, reviewCard } = useLearn();
  const [deck, setDeck] = useState<string>("all");
  const [reverse, setReverse] = useState(false);
  const [queue, setQueue] = useState<Term[] | null>(null);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionDone, setSessionDone] = useState(0);

  const pathOf = useMemo(() => Object.fromEntries(COURSES.map((c) => [c.id, c.pathId])), []);
  const deckTerms = useMemo(() => GLOSSARY.filter((t) => deck === "all" || pathOf[t.course] === deck), [deck, pathOf]);

  const hasCards = Object.keys(state.cards).length > 0;
  const today = hasCards ? todayKey() : "";
  const isDue = (t: Term) => {
    const c = state.cards[termId(t)];
    return !c || c.due <= today;
  };
  const due = deckTerms.filter(isDue);
  const learned = deckTerms.filter((t) => (state.cards[termId(t)]?.box ?? 0) >= 3).length;
  const boxCounts = [0, 1, 2, 3, 4, 5].map((b) => deckTerms.filter((t) => (state.cards[termId(t)]?.box ?? -1) === b).length);
  const newCount = deckTerms.filter((t) => !state.cards[termId(t)]).length;

  const start = (all = false) => {
    const pool = all ? [...deckTerms] : [...due];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setQueue(pool.slice(0, 30));
    setPos(0);
    setFlipped(false);
    setSessionDone(0);
  };

  const answer = (known: boolean) => {
    if (!queue) return;
    const t = queue[pos];
    reviewCard(termId(t), known);
    setSessionDone((n) => n + 1);
    if (!known) setQueue([...queue, t]);
    setPos((p) => p + 1);
    setFlipped(false);
  };

  const card = queue && pos < queue.length ? queue[pos] : null;

  return (
    <div className="mx-auto max-w-4xl">
      <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { label: "Flashcards" }]} />
      <h1 className="text-[30px] font-semibold tracking-tight text-ink">Flashcards</h1>
      <p className="mt-1 text-[14.5px] text-ink-2">
        Spaced repetition: cards you know come back after 1, 2, 4, 8 and 16 days; cards you miss return today.
      </p>

      {!queue ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="rounded-2xl border border-line bg-panel surface-3d p-6">
            <div className="text-[12.5px] font-medium text-ink-2">Deck</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[{ id: "all", title: "All terms" }, ...PATHS.map((p) => ({ id: p.id, title: p.title }))].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDeck(d.id)}
                  className={cn("rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition", deck === d.id ? "bg-accent text-accent-ink" : "bg-panel-2 text-ink-2 ring-1 ring-inset ring-line hover:text-ink")}
                >
                  {d.title}
                </button>
              ))}
            </div>
            <label className="mt-5 flex items-center gap-2 text-[13px] text-ink-2">
              <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} className="accent-[var(--accent)]" />
              Show the definition first (recall the term)
            </label>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button variant="primary" className="h-11 px-5 text-[14px]" onClick={() => start(false)} disabled={due.length === 0}>
                <Repeat2 size={16} /> Review {Math.min(30, due.length)} due card{due.length === 1 ? "" : "s"}
              </Button>
              <Button variant="secondary" className="h-11 px-5 text-[14px]" onClick={() => start(true)}>
                <Shuffle size={16} /> Practise the whole deck
              </Button>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-panel surface-3d p-5">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <Layers3 size={15} className="text-accent" /> Deck status
            </div>
            <div className="num mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                [deckTerms.length, "cards"],
                [due.length, "due"],
                [learned, "learned"],
              ].map(([v, k]) => (
                <div key={k as string} className="rounded-lg bg-panel-2 py-2">
                  <div className="text-[18px] font-semibold text-ink">{v}</div>
                  <div className="text-[11px] text-ink-3">{k}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-1.5">
              {([["New", newCount], ...boxCounts.map((n, b) => [b === 0 ? "Again" : `Box ${b}`, n])] as [string, number][]).map(([k, n]) => (
                <div key={k} className="flex items-center gap-2 text-[11.5px] text-ink-3">
                  <span className="w-14 shrink-0">{k}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-panel-3">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${deckTerms.length ? (n / deckTerms.length) * 100 : 0}%` }} />
                  </span>
                  <span className="num w-8 text-right">{n}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : card ? (
        <div className="mt-6">
          <div className="mb-3 flex items-center justify-between text-[12.5px] text-ink-3">
            <span>
              Card <span className="num text-ink">{pos + 1}</span> of <span className="num text-ink">{queue.length}</span>
            </span>
            <button type="button" onClick={() => setQueue(null)} className="flex items-center gap-1 hover:text-ink">
              <Undo2 size={13} /> End session
            </button>
          </div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="group relative grid min-h-[300px] w-full place-items-center rounded-2xl border border-line bg-panel surface-3d p-8 text-center shadow-sm transition hover:border-accent-line"
            aria-label={flipped ? "Hide answer" : "Reveal answer"}
          >
            <div>
              <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">{flipped ? "Answer" : reverse ? "Which term is this?" : "Define this term"}</div>
              {(reverse ? !flipped : flipped) ? (
                <p className="mx-auto max-w-xl text-[19px] leading-relaxed text-ink">{card.def}</p>
              ) : (
                <p className="text-[34px] font-semibold tracking-tight text-ink">{card.term}</p>
              )}
              {!flipped && <div className="mt-6 text-[12.5px] text-ink-3">Click or press to reveal</div>}
            </div>
          </button>
          <div className={cn("mt-4 grid grid-cols-2 gap-3 transition", flipped ? "opacity-100" : "pointer-events-none opacity-30")}>
            <Button variant="secondary" className="h-12 text-[14px]" onClick={() => answer(false)}>
              <RotateCcw size={16} /> Again
            </Button>
            <Button variant="primary" className="h-12 text-[14px]" onClick={() => answer(true)}>
              <Check size={16} /> Got it
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-line bg-panel surface-3d p-10 text-center">
          <Check size={34} className="mx-auto text-good-ink" />
          <div className="mt-3 text-[20px] font-semibold text-ink">Session complete</div>
          <p className="mt-1 text-[14px] text-ink-2">
            {sessionDone} reviews done. Cards you knew are scheduled for later; come back tomorrow for the next due set.
          </p>
          <Button variant="primary" className="mt-5" onClick={() => setQueue(null)}>
            Back to decks
          </Button>
        </div>
      )}
    </div>
  );
}
