"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, Check, CircleCheck, CircleX, RotateCcw, Trophy } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { cn } from "@/components/ui/Panel";
import { Rich } from "./Rich";
import type { Question } from "@/lib/learn/types";

type Answer = { choice?: number; text?: string; correct: boolean };

function parseNum(s: string) {
  const v = Number(s.replace(/,/g, "").trim());
  return s.trim() === "" || !Number.isFinite(v) ? NaN : v;
}

export function grade(q: Question, choice: number | null, text: string): boolean {
  if (q.kind === "mc") return choice === q.answer;
  const v = parseNum(text);
  return Number.isFinite(v) && Math.abs(v - q.answer) <= q.tolerance + 1e-9;
}

function correctText(q: Question) {
  return q.kind === "mc" ? q.options[q.answer] : `${q.answer.toLocaleString("en-US")} ${q.unit}`.trim();
}

/** Renders one question's input area. */
function QuestionInput({
  q,
  choice,
  setChoice,
  text,
  setText,
  locked,
  onEnter,
}: {
  q: Question;
  choice: number | null;
  setChoice: (i: number) => void;
  text: string;
  setText: (s: string) => void;
  locked: boolean;
  onEnter?: () => void;
}) {
  if (q.kind === "mc") {
    return (
      <div className="flex flex-col gap-2" role="radiogroup">
        {q.options.map((o, i) => {
          const selected = choice === i;
          const isAnswer = locked && i === q.answer;
          const wrongPick = locked && selected && i !== q.answer;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={locked}
              onClick={() => setChoice(i)}
              className={cn(
                "flex items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left text-[14px] transition",
                !locked && (selected ? "border-accent bg-accent-soft text-ink" : "border-line bg-panel-2 text-ink-2 hover:border-line-strong hover:text-ink"),
                isAnswer && "border-[color-mix(in_oklab,var(--good)_60%,transparent)] bg-[color-mix(in_oklab,var(--good)_12%,transparent)] text-ink",
                wrongPick && "border-[color-mix(in_oklab,var(--critical)_55%,transparent)] bg-[color-mix(in_oklab,var(--critical)_10%,transparent)] text-ink",
                locked && !isAnswer && !wrongPick && "border-line bg-panel-2 text-ink-3",
              )}
            >
              <span
                className={cn(
                  "num mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[11px] font-semibold",
                  selected && !locked ? "border-accent bg-accent text-accent-ink" : "border-line-strong text-ink-3",
                  isAnswer && "border-transparent bg-[var(--good)] text-white",
                  wrongPick && "border-transparent bg-[var(--critical)] text-white",
                )}
              >
                {isAnswer ? <Check size={12} /> : String.fromCharCode(65 + i)}
              </span>
              <span>
                <Rich text={o} />
              </span>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="flex max-w-sm items-center rounded-lg border border-line bg-panel-2 focus-within:border-accent focus-within:ring-2 focus-within:ring-[var(--focus)]">
      <input
        type="text"
        inputMode="decimal"
        value={text}
        disabled={locked}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
        placeholder="Your answer"
        aria-label="Numeric answer"
        className="num h-11 w-full bg-transparent px-3.5 text-[15px] text-ink outline-none placeholder:text-ink-3"
      />
      {q.unit && q.unit !== "—" && <span className="shrink-0 pr-3.5 text-[13px] text-ink-3">{q.unit}</span>}
    </div>
  );
}

function Feedback({ q, correct }: { q: Question; correct: boolean }) {
  return (
    <div
      className={cn(
        "mt-3 rounded-lg px-3.5 py-3 text-[13.5px] leading-relaxed ring-1 ring-inset",
        correct
          ? "bg-[color-mix(in_oklab,var(--good)_10%,transparent)] ring-[color-mix(in_oklab,var(--good)_35%,transparent)]"
          : "bg-[color-mix(in_oklab,var(--critical)_8%,transparent)] ring-[color-mix(in_oklab,var(--critical)_30%,transparent)]",
      )}
    >
      <div className={cn("mb-0.5 flex items-center gap-1.5 font-semibold", correct ? "text-good-ink" : "text-critical-ink")}>
        {correct ? <CircleCheck size={15} /> : <CircleX size={15} />}
        {correct ? "Correct" : `Not quite — the answer is ${correctText(q)}`}
      </div>
      <p className="text-ink-2">
        <Rich text={q.why} />
      </p>
    </div>
  );
}

/** A standalone single question used inside lessons ("Check your understanding"). */
export function InlineCheck({ q }: { q: Question }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  const ready = q.kind === "mc" ? choice !== null : text.trim() !== "";
  const check = () => ready && setResult(grade(q, choice, text));
  return (
    <div className="my-6 rounded-xl border border-accent-line bg-accent-soft p-4 sm:p-5">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent">Check your understanding</div>
      <p className="mb-3 text-[15px] font-medium leading-snug text-ink">
        <Rich text={q.q} />
      </p>
      <QuestionInput q={q} choice={choice} setChoice={setChoice} text={text} setText={setText} locked={result !== null} onEnter={check} />
      {result === null ? (
        <Button size="sm" variant="primary" className="mt-3" onClick={check} disabled={!ready}>
          Check answer
        </Button>
      ) : (
        <>
          <Feedback q={q} correct={result} />
          <Button
            size="sm"
            variant="ghost"
            className="mt-2"
            onClick={() => {
              setResult(null);
              setChoice(null);
              setText("");
            }}
          >
            <RotateCcw size={13} /> Try again
          </Button>
        </>
      )}
    </div>
  );
}

/** Multi-question runner for lesson quizzes (immediate feedback) and exams (results at end). */
export function Quiz({
  questions,
  mode,
  passMark,
  onComplete,
  afterResults,
}: {
  questions: (Question & { from?: string })[];
  mode: "immediate" | "end";
  passMark: number;
  onComplete: (score: number) => void;
  afterResults?: (score: number) => ReactNode;
}) {
  const [attempt, setAttempt] = useState(0);
  return (
    <QuizRun key={attempt} questions={questions} mode={mode} passMark={passMark} onComplete={onComplete} afterResults={afterResults} onRetry={() => setAttempt((a) => a + 1)} />
  );
}

function QuizRun({
  questions,
  mode,
  passMark,
  onComplete,
  afterResults,
  onRetry,
}: {
  questions: (Question & { from?: string })[];
  mode: "immediate" | "end";
  passMark: number;
  onComplete: (score: number) => void;
  afterResults?: (score: number) => ReactNode;
  onRetry: () => void;
}) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [done, setDone] = useState(false);

  const q = questions[i];
  const total = questions.length;
  const ready = q && (q.kind === "mc" ? choice !== null : text.trim() !== "");

  const commit = () => {
    if (!ready) return;
    const a: Answer = { choice: choice ?? undefined, text, correct: grade(q, choice, text) };
    const next = [...answers];
    next[i] = a;
    setAnswers(next);
    if (mode === "immediate" && !checked) {
      setChecked(true);
      return;
    }
    advance(next);
  };

  const advance = (list: Answer[]) => {
    if (i + 1 >= total) {
      const score = list.filter((a) => a?.correct).length / total;
      setDone(true);
      onComplete(score);
      return;
    }
    setI(i + 1);
    setChoice(null);
    setText("");
    setChecked(false);
  };

  if (done) {
    const correct = answers.filter((a) => a?.correct).length;
    const score = correct / total;
    const pass = score >= passMark;
    return (
      <div>
        <div className={cn("flex flex-wrap items-center gap-5 rounded-xl p-5 ring-1 ring-inset", pass ? "bg-[color-mix(in_oklab,var(--good)_10%,transparent)] ring-[color-mix(in_oklab,var(--good)_35%,transparent)]" : "bg-panel-2 ring-line")}>
          <div className={cn("grid size-16 place-items-center rounded-full", pass ? "bg-[var(--good)] text-white" : "bg-panel-3 text-ink-2")}>
            {pass ? <Trophy size={28} /> : <RotateCcw size={26} />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="num text-[30px] font-semibold leading-none text-ink">{Math.round(score * 100)}%</div>
            <div className="mt-1 text-[14px] text-ink-2">
              {correct} of {total} correct · pass mark {Math.round(passMark * 100)}% — {pass ? <span className="font-semibold text-good-ink">passed</span> : <span className="font-semibold text-ink">not yet passed</span>}
            </div>
          </div>
          <Button variant={pass ? "secondary" : "primary"} onClick={onRetry}>
            <RotateCcw size={14} /> Try again
          </Button>
        </div>
        {afterResults?.(score)}
        <div className="mt-5">
          <div className="mb-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">Review</div>
          <ol className="flex flex-col gap-2.5">
            {questions.map((qq, k) => {
              const a = answers[k];
              return (
                <li key={k} className="rounded-lg border border-line bg-panel-2 px-4 py-3">
                  <div className="flex items-start gap-2">
                    {a?.correct ? <CircleCheck size={16} className="mt-0.5 shrink-0 text-good-ink" /> : <CircleX size={16} className="mt-0.5 shrink-0 text-critical-ink" />}
                    <div className="min-w-0 text-[13.5px]">
                      <div className="font-medium text-ink">
                        <Rich text={qq.q} />
                      </div>
                      {!a?.correct && (
                        <div className="mt-1 text-ink-2">
                          Your answer: <span className="text-ink">{qq.kind === "mc" ? (a?.choice !== undefined ? qq.options[a.choice] : "—") : a?.text || "—"}</span> · Correct: <span className="font-medium text-good-ink">{correctText(qq)}</span>
                        </div>
                      )}
                      <div className="mt-1 text-[12.5px] text-ink-3">
                        <Rich text={qq.why} />
                        {qq.from && <span className="ml-1 italic">— {qq.from}</span>}
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 text-[12.5px] text-ink-3">
        <span>
          Question <span className="num text-ink">{i + 1}</span> of <span className="num text-ink">{total}</span>
          {q.kind === "num" && <span className="ml-2 rounded bg-panel-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">calculation</span>}
        </span>
        {q.from && <span className="truncate italic">{q.from}</span>}
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-panel-3">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(i / total) * 100}%` }} />
      </div>
      <p className="mb-4 text-[16px] font-medium leading-snug text-ink">
        <Rich text={q.q} />
      </p>
      <QuestionInput q={q} choice={choice} setChoice={setChoice} text={text} setText={setText} locked={checked} onEnter={commit} />
      {checked && answers[i] && <Feedback q={q} correct={answers[i].correct} />}
      <div className="mt-4 flex justify-end">
        <Button variant="primary" onClick={checked ? () => advance(answers) : commit} disabled={!ready && !checked}>
          {mode === "immediate" && !checked ? "Check" : i + 1 >= total ? "See results" : "Next"}
          <ArrowRight size={14} />
        </Button>
      </div>
    </div>
  );
}
