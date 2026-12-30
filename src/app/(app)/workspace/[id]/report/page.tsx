import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { PageContainer } from "@/components/ui/Panel";
import { PrintButton } from "@/components/ui/PrintButton";
import { LogoMark } from "@/components/shell/Logo";
import { requireUserDoc } from "@/lib/auth/dal";
import { WorkspaceError, exportResults } from "@/lib/workspace/server";
import { dayBound } from "@/lib/training/export";
import { SCENARIO_LABEL, traineeStats } from "@/lib/training/results";

/** Per-user record behind a private id, rendered per request (see the workspace page). */
export const instant = false;

export const metadata: Metadata = { title: "Training record" };

const fmtDay = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fmtAt = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
/** The request time (a Server Component renders once per request). */
const requestTime = async () => new Date();
const mins = (s: number) => (s < 60 ? "<1 min" : `${Math.round(s / 60)} min`);

async function Report({ params, searchParams }: { params: PageProps<"/workspace/[id]/report">["params"]; searchParams: PageProps<"/workspace/[id]/report">["searchParams"] }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const user = await requireUserDoc(`/workspace/${id}/report`);
  const from = dayBound(sp.from);
  const to = dayBound(sp.to, true);
  let data;
  try {
    data = await exportResults(user, id, { from, to });
  } catch (e) {
    if (e instanceof WorkspaceError) notFound();
    throw e;
  }
  const now = await requestTime();
  const rows = traineeStats(data.results, data.people);
  const email = new Map(data.people.map((p) => [p.userId, p.email]));
  const scored = data.results.filter((r) => r.score !== null).sort((a, b) => a.userName.localeCompare(b.userName) || a.at.localeCompare(b.at));
  const range = from || to ? `${from ? fmtDay(from) : "the start"} to ${to ? fmtDay(to) : "today"}` : "All recorded training";
  const q = new URLSearchParams({ ...(typeof sp.from === "string" ? { from: sp.from } : {}), ...(typeof sp.to === "string" ? { to: sp.to } : {}) }).toString();
  const csv = (kind: string) => `/api/workspaces/${id}/results/export?kind=${kind}${q ? `&${q}` : ""}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <Link href={`/workspace/${id}`} className="inline-flex items-center gap-1.5 text-[13px] text-ink-3 hover:text-ink">
            <ArrowLeft size={14} /> Back to {data.name}
          </Link>
          <h1 className="mt-2 text-[26px] font-semibold tracking-tight text-ink">Training record</h1>
          <p className="mt-1 text-[13.5px] text-ink-2">
            {data.all ? "Every trainee's scored drills and practice time." : "Your own scored drills and practice time."} Print it or save it as a PDF for your
            training files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={csv("summary")} className="btn-glass inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium">
            <Download size={14} /> Summary CSV
          </a>
          <a href={csv("attempts")} className="btn-glass inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium">
            <Download size={14} /> Attempts CSV
          </a>
          <PrintButton />
        </div>
      </div>

      <form className="surface-3d flex flex-wrap items-end gap-3 rounded-xl border border-line p-4 print:hidden">
        <label className="text-[12.5px] text-ink-2">
          From
          <input type="date" name="from" defaultValue={typeof sp.from === "string" ? sp.from : ""} className="well-3d mt-1 block h-9 rounded-lg border border-line bg-panel-2 px-2 text-[13.5px] text-ink" />
        </label>
        <label className="text-[12.5px] text-ink-2">
          To
          <input type="date" name="to" defaultValue={typeof sp.to === "string" ? sp.to : ""} className="well-3d mt-1 block h-9 rounded-lg border border-line bg-panel-2 px-2 text-[13.5px] text-ink" />
        </label>
        <button className="btn-glass h-9 rounded-lg px-3 text-[13px] font-semibold">Apply dates</button>
        {q && (
          <Link href={`/workspace/${id}/report`} className="h-9 px-2 text-[13px] leading-9 text-ink-3 hover:text-ink">
            Clear
          </Link>
        )}
      </form>

      <article className="surface-3d rounded-2xl border border-line p-6 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <LogoMark size={34} />
            <div>
              <div className="text-[19px] font-semibold text-ink">Training record · {data.name}</div>
              <div className="text-[12.5px] text-ink-3">{range}</div>
            </div>
          </div>
          <div className="text-right text-[12px] text-ink-3">
            Generated {fmtAt(now.toISOString())} UTC
            <br />
            by {user.name}
          </div>
        </header>

        <h2 className="mt-5 text-[15px] font-semibold text-ink">Summary</h2>
        <table className="mt-2 w-full text-[12.5px]">
          <thead className="text-left text-ink-3">
            <tr className="border-b border-line">
              <th className="py-1.5 pr-2 font-medium">Trainee</th>
              <th className="px-2 py-1.5 font-medium">Kick drill best</th>
              <th className="px-2 py-1.5 font-medium">Hazard hunt best</th>
              <th className="px-2 py-1.5 text-right font-medium">Attempts</th>
              <th className="px-2 py-1.5 text-right font-medium">Practice</th>
              <th className="py-1.5 pl-2 text-right font-medium">Last active</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const cell = (k: "kick-drill" | "hazard-hunt") => {
                const st = t.scored[k];
                if (!st.attempts) return <span className="text-ink-3">Not tried</span>;
                return (
                  <>
                    <span className="num font-semibold text-ink">{st.best}</span>
                    <span className="text-ink-3"> · {st.passes > 0 ? "passed" : "not yet passed"}</span>
                  </>
                );
              };
              return (
                <tr key={t.userId} className="border-b border-line align-top">
                  <td className="py-1.5 pr-2">
                    <div className="font-medium text-ink">{t.name}</div>
                    {email.get(t.userId) && <div className="text-[11.5px] text-ink-3">{email.get(t.userId)}</div>}
                  </td>
                  <td className="px-2 py-1.5">{cell("kick-drill")}</td>
                  <td className="px-2 py-1.5">{cell("hazard-hunt")}</td>
                  <td className="num px-2 py-1.5 text-right text-ink-2">{t.scored["kick-drill"].attempts + t.scored["hazard-hunt"].attempts}</td>
                  <td className="num px-2 py-1.5 text-right text-ink-2">{mins(t.practiceSeconds)}</td>
                  <td className="py-1.5 pl-2 text-right text-ink-2">{t.lastAt ? fmtAt(t.lastAt) : "Never"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-[11.5px] text-ink-3">A score of 70 or more out of 100 is a pass. Practice is time in Field Life and the rig walk.</p>

        <h2 className="mt-6 text-[15px] font-semibold text-ink">Scored attempts</h2>
        {scored.length === 0 ? (
          <p className="mt-2 text-[13px] text-ink-3">No scored attempts in this period.</p>
        ) : (
          <table className="mt-2 w-full text-[12px]">
            <thead className="text-left text-ink-3">
              <tr className="border-b border-line">
                <th className="py-1.5 pr-2 font-medium">Date (UTC)</th>
                <th className="px-2 py-1.5 font-medium">Trainee</th>
                <th className="px-2 py-1.5 font-medium">Drill</th>
                <th className="px-2 py-1.5 text-right font-medium">Score</th>
                <th className="py-1.5 pl-2 font-medium">Breakdown</th>
              </tr>
            </thead>
            <tbody>
              {scored.map((r) => (
                <tr key={r.id} className="break-inside-avoid border-b border-line align-top">
                  <td className="whitespace-nowrap py-1.5 pr-2 text-ink-2">{fmtAt(r.at)}</td>
                  <td className="px-2 py-1.5 text-ink">{r.userName}</td>
                  <td className="px-2 py-1.5 text-ink-2">{SCENARIO_LABEL[r.scenario]}</td>
                  <td className="num whitespace-nowrap px-2 py-1.5 text-right">
                    <span className="font-semibold text-ink">{r.score}</span>
                    <span className="text-ink-3"> {r.passed ? "pass" : "below 70"}</span>
                  </td>
                  <td className="py-1.5 pl-2 text-ink-2">
                    {r.parts.map((p) => `${p.label} ${p.got}/${p.max}`).join(" · ")}
                    {r.faults.length > 0 && <div className="text-[11.5px] text-ink-3">Points lost for: {r.faults.join("; ")}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <footer className="mt-6 border-t border-line pt-3 text-[11px] leading-relaxed text-ink-3">
          DrillSim rig training is preparation and refresher practice. It complements accredited well-control certification and does not replace it.
        </footer>
      </article>
    </div>
  );
}

export default function ReportPage(props: PageProps<"/workspace/[id]/report">) {
  return (
    <PageContainer>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-panel-2" />}>
        <Report params={props.params} searchParams={props.searchParams} />
      </Suspense>
    </PageContainer>
  );
}
