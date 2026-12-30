import Link from "next/link";
import { GraduationCap, FileDown } from "lucide-react";
import { Panel, cn } from "@/components/ui/Panel";
import { Badge } from "@/components/ui/Stat";
import { SCENARIO_LABEL, traineeStats, type ResultView, type ScenarioStats } from "@/lib/training/results";

const RECENT = 30;

function hours(sec: number) {
  if (sec < 60) return sec > 0 ? "<1 min" : "—";
  if (sec < 3600) return `${Math.round(sec / 60)} min`;
  return `${(sec / 3600).toFixed(1)} h`;
}

function Scored({ st }: { st: ScenarioStats }) {
  if (!st.attempts) return <span className="text-[12.5px] text-ink-3">Not tried</span>;
  return (
    <div className="flex items-center gap-2.5">
      <span className="num w-8 text-right text-[16px] font-semibold text-ink" title="Best score">
        {st.best ?? "—"}
      </span>
      <span className="text-[12px] leading-tight text-ink-3">
        {st.passes > 0 ? (
          <Badge status="good">Passed</Badge>
        ) : (
          <Badge status="warning">Not yet</Badge>
        )}
        <span className="mt-0.5 block">
          last <span className="num text-ink-2">{st.last ?? "—"}</span> · {st.attempts} {st.attempts === 1 ? "try" : "tries"}
        </span>
      </span>
    </div>
  );
}

/**
 * The instructor view: scores from the scored scenarios and time spent practising, per trainee,
 * then the latest attempts with their breakdown. Members see only their own results.
 */
export function TrainingPanel({
  results,
  all,
  people,
  ago,
  workspaceId,
}: {
  results: ResultView[];
  all: boolean;
  people: { userId: string; name: string }[];
  ago: (iso: string) => string;
  workspaceId: string;
}) {
  const rows = traineeStats(results, all ? people : people.filter((p) => results.some((r) => r.userId === p.userId)));
  const active = rows.filter((r) => r.lastAt).length;
  const rate = (k: "kick-drill" | "hazard-hunt") => {
    const tried = rows.filter((r) => r.scored[k].attempts > 0);
    return tried.length ? { passed: tried.filter((r) => r.scored[k].passes > 0).length, tried: tried.length } : null;
  };
  const kick = rate("kick-drill");
  const hunt = rate("hazard-hunt");
  const practice = rows.reduce((s, r) => s + r.practiceSeconds, 0);
  const recent = results.slice(0, RECENT);

  return (
    <Panel
      title="Training"
      icon={<GraduationCap size={15} />}
      subtitle={
        all
          ? "Kick drill and hazard hunt scores, and time practising, for everyone in the workspace. Results arrive when a trainee picks this workspace on the training page."
          : "Your own results. You and the workspace admins can see them."
      }
      actions={
        <div className="flex flex-wrap gap-1.5">
          {results.length > 0 && (
            <Link
              href={`/workspace/${workspaceId}/report`}
              className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium"
              title="Printable record and CSV downloads for your training files"
            >
              <FileDown size={13} /> Export record
            </Link>
          )}
          <Link href="/training" className="btn-glass inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] font-medium">
            Open training
          </Link>
        </div>
      }
      bodyClassName="p-0"
    >
      {results.length === 0 ? (
        <div className="p-5 text-[13.5px] leading-relaxed text-ink-2">
          No results yet. On the{" "}
          <Link href="/training" className="font-medium text-accent hover:underline">
            training page
          </Link>
          , use <strong>Choose a workspace</strong> under Instructor view to pick this one, then run the kick drill or the hazard hunt. Field Life sessions are logged too.
        </div>
      ) : (
        <>
          {all && (
            <dl className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
              {[
                ["Active trainees", `${active} of ${rows.length}`],
                ["Kick drill passed", kick ? `${kick.passed} of ${kick.tried}` : "—"],
                ["Hazard hunt passed", hunt ? `${hunt.passed} of ${hunt.tried}` : "—"],
                ["Time practising", hours(practice)],
              ].map(([k, v]) => (
                <div key={k} className="bg-panel px-4 py-2.5">
                  <dt className="text-[11.5px] text-ink-3">{k}</dt>
                  <dd className="num text-[17px] font-semibold text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[680px] text-[13px]">
              <thead className="bg-panel-2 text-left text-[12px] text-ink-3">
                <tr>
                  <th className="px-4 py-2 font-medium">Trainee</th>
                  <th className="px-2 py-2 font-medium">Kick drill (best)</th>
                  <th className="px-2 py-2 font-medium">Hazard hunt (best)</th>
                  <th className="px-2 py-2 text-right font-medium">Practice</th>
                  <th className="px-4 py-2 font-medium">Last active</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.userId} className="border-t border-line align-middle">
                    <td className="px-4 py-2.5 font-medium text-ink">{r.name}</td>
                    <td className="px-2 py-2">
                      <Scored st={r.scored["kick-drill"]} />
                    </td>
                    <td className="px-2 py-2">
                      <Scored st={r.scored["hazard-hunt"]} />
                    </td>
                    <td className="num px-2 text-right text-ink-2" title="Field Life sessions and rig walks">
                      {hours(r.practiceSeconds)}
                    </td>
                    <td className="px-4 text-[12.5px] text-ink-2">{r.lastAt ? ago(r.lastAt) : <span className="text-ink-3">Never</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-line px-4 py-3">
            <div className="mb-1.5 text-[11.5px] font-semibold tracking-wide text-ink-3 uppercase">Latest attempts</div>
            <ul className="flex flex-col gap-1">
              {recent.map((r) => {
                const scored = r.score !== null;
                return (
                  <li key={r.id}>
                    <details className="group rounded-lg border border-line bg-panel-2 open:bg-panel">
                      <summary className={cn("flex cursor-pointer list-none items-center gap-2.5 px-3 py-2 text-[13px]", !scored && "cursor-default")}>
                        <span className="w-20 shrink-0 text-[12px] text-ink-3">{ago(r.at)}</span>
                        <span className="min-w-0 flex-1 truncate">
                          {all && <span className="font-medium text-ink">{r.userName} · </span>}
                          <span className="text-ink-2">{SCENARIO_LABEL[r.scenario]}</span>
                          {r.summary && <span className="text-ink-3"> · {r.summary}</span>}
                        </span>
                        {scored ? (
                          <>
                            <span className="num font-semibold text-ink">{r.score}/100</span>
                            <Badge status={r.passed ? "good" : "warning"}>{r.passed ? "Pass" : "Below 70"}</Badge>
                          </>
                        ) : (
                          <span className="num text-[12.5px] text-ink-3">{hours(r.seconds)}</span>
                        )}
                      </summary>
                      {(r.parts.length > 0 || r.faults.length > 0) && (
                        <div className="border-t border-line px-3 py-2.5 text-[12.5px]">
                          {r.parts.length > 0 && (
                            <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                              {r.parts.map((p) => (
                                <li key={p.label}>
                                  <div className="flex justify-between gap-2">
                                    <span className="font-medium text-ink">{p.label}</span>
                                    <span className="num text-ink-2">
                                      {p.got} / {p.max}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-line" aria-hidden>
                                    <div className="h-full rounded-full bg-accent" style={{ width: `${p.max ? Math.round((p.got / p.max) * 100) : 0}%` }} />
                                  </div>
                                  {p.note && <div className="mt-0.5 text-[12px] text-ink-3">{p.note}</div>}
                                </li>
                              ))}
                            </ul>
                          )}
                          {r.faults.length > 0 && (
                            <div className="mt-2">
                              <div className="text-[11.5px] font-semibold text-ink-3">Points lost for</div>
                              <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-ink-2">
                                {r.faults.map((f, i) => (
                                  <li key={i}>{f}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <div className="mt-2 text-[11.5px] text-ink-3">
                            {new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · took {hours(r.seconds)}
                          </div>
                        </div>
                      )}
                    </details>
                  </li>
                );
              })}
            </ul>
            {results.length > RECENT && <p className="mt-2 text-[12px] text-ink-3">Showing the latest {RECENT} of {results.length}.</p>}
          </div>
          <p className="border-t border-line px-4 py-2.5 text-[11.5px] leading-relaxed text-ink-3">
            Practice and refresher training. These scores are not a well control or safety certificate and do not replace accredited courses.
          </p>
        </>
      )}
    </Panel>
  );
}
