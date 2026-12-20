"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, GraduationCap, TriangleAlert, Wrench } from "lucide-react";
import {
  PLANS,
  SITUATIONS,
  TASK,
  canInject,
  canStart,
  chanceOf,
  fishLimit,
  fmtMoney,
  inject,
  mdOf,
  openPlans,
  padWells,
  pick,
  remedies,
  skidTo,
  startTask,
  taskCost,
  taskDays,
  type FieldState,
  type PlanId,
} from "@/lib/field/model";
import { overbalanceOf, phaseOf } from "@/lib/field/ops";
import { cn } from "@/components/ui/Panel";
import { CellarMap } from "./console";
import { HudButton, type Act } from "./controls";
import { Section } from "./panels";

const num = (v: number) => Math.round(v).toLocaleString("en-US");

/* ------------------------------------------------------------------ */
/* Downhole problem: what it is, how to tell, and the ways out          */
/* ------------------------------------------------------------------ */

type Problem = { title: string; text: string; signs: [string, string][]; tone: "alarm" | "warn" };

export function problemOf(s: FieldState): Problem | null {
  const d = s.drill;
  if (s.stage !== "drill") return null;
  const f = d.fish;
  if (d.kick && d.status !== "shut-in")
    return {
      title: "Kick",
      tone: "alarm",
      text: "Formation fluid is flowing into the well. Every minute lets more in, and gas expands as it rises.",
      signs: [
        ["Returns", `${Math.round(d.flowOut)}% of flow in`],
        ["Pit gain", `+${d.influx.toFixed(1)} bbl`],
      ],
    };
  if (d.status === "shut-in")
    return {
      title: "Well shut in",
      tone: "warn",
      text: "The BOP is closed and the pressures have stabilised. Circulate kill mud to regain control.",
      signs: [
        ["Drill pipe", `${num(d.sidpp)} psi`],
        ["Casing", `${num(d.sicp)} psi`],
      ],
    };
  if (f?.kind === "string")
    return {
      title: "Fish in the hole",
      tone: "alarm",
      text: `${num(f.base - f.top)} ft of ${f.name} is lost downhole. The top of the fish is at ${num(mdOf(s, f.top))} ft MD.`,
      signs: [
        ["Runs so far", f.attempts ? `${f.attempts} missed` : "none"],
        ["Fish top", f.dressed ? "milled square" : "ragged"],
        ["Around it", f.washed ? "washed clean" : "packed with cuttings"],
      ],
    };
  if (f)
    return {
      title: "Junk on bottom",
      tone: "alarm",
      text: `${f.name.charAt(0).toUpperCase()}${f.name.slice(1)} on the bottom of the hole. A new bit would be ruined in minutes.`,
      signs: [
        ["Torque", "erratic, bit bouncing"],
        ["Size", f.small ? "small, loose" : "heavy cones"],
        ["Runs so far", f.attempts ? `${f.attempts} missed` : "none"],
      ],
    };
  if (d.status === "stuck" && d.stuckBy === "diff")
    return {
      title: "Differentially stuck",
      tone: "alarm",
      text: "Mud pressure is holding the collars in the filter cake of a permeable bed.",
      signs: [
        ["Circulation", "free, full returns"],
        ["Up, down, rotate", "no movement"],
        ["Overbalance", `${num(overbalanceOf(s))} psi`],
      ],
    };
  if (d.status === "stuck")
    return {
      title: "Packed off",
      tone: "alarm",
      text: "Cuttings have bridged around the string.",
      signs: [
        ["Circulation", "restricted, pressure up"],
        ["Cuttings bed", `${Math.round(d.cuttings * 100)}%`],
        ["Attempts", d.tries ? String(d.tries) : "none"],
      ],
    };
  if (d.losing)
    return {
      title: "Lost circulation",
      tone: "alarm",
      text: "Mud is going into fractures. If the level in the annulus drops too far, the well can kick.",
      signs: [
        ["Loss rate", `${Math.round(d.lossRate)} bbl/h`],
        ["Returns", `${Math.round(d.flowOut)}%`],
      ],
    };
  if (d.washout > 0 && d.flags.wash)
    return {
      title: "Washout in the string",
      tone: "warn",
      text: "Mud is jetting through a crack in the pipe. The hole grows until the joint parts.",
      signs: [
        ["Pump strokes", "steady"],
        ["Pump pressure", "falling"],
      ],
    };
  return null;
}

const SIMPLE = ["shutin", "kill", "lcm", "washout"];

export function ProblemPanel({ s, act }: { s: FieldState; act: Act }) {
  const p = problemOf(s);
  if (!p) return null;
  const list = [
    ...SIMPLE.filter((id) => canStart(s, id).ok).map((id) => ({ id, task: TASK[id], chance: null as number | null, days: taskDays(s, TASK[id]), cost: taskCost(s, TASK[id]) })),
    ...remedies(s),
  ];
  const limit = fishLimit(s);
  const f = s.drill.fish;
  return (
    <div className={cn("mx-3 mt-2 mb-3 overflow-hidden rounded-lg border", p.tone === "alarm" ? "border-[#ff6b6b]/45 bg-[#3a1214]/55" : "border-[#ffc14d]/40 bg-[#33260b]/55")}>
      <div className="p-2.5">
        <div className="flex items-center gap-2">
          <TriangleAlert className={cn("size-4 shrink-0", p.tone === "alarm" ? "text-[#ff8a8a]" : "text-[#ffc14d]")} />
          <div className="text-[14px] font-semibold text-white">{p.title}</div>
          {s.training && (
            <span className="ml-auto flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/80">
              <GraduationCap className="size-3" /> Training, not scored
            </span>
          )}
        </div>
        <p className="mt-1 text-[12px] leading-snug text-white/80">{p.text}</p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11.5px]">
          {p.signs.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-white/55">{k}</dt>
              <dd className="text-right font-medium text-white">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      {s.task ? (
        <div className="border-t border-white/10 px-2.5 py-2 text-[12px]">
          <div className="flex justify-between gap-2">
            <span className="font-semibold text-white">{pick(TASK[s.task.id].title, s.env)}</span>
            <span className="font-mono text-white/60">{Math.round(Math.min(1, s.task.t / s.task.dur) * 100)}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#ff7a33]" style={{ width: `${Math.min(1, s.task.t / s.task.dur) * 100}%` }} />
          </div>
          <div className="mt-1 text-white/65">{phaseOf(s) ?? "In progress"}</div>
        </div>
      ) : (
        list.length > 0 && (
          <ul className="border-t border-white/10">
            {list.map((r, i) => (
              <li key={r.id} className={cn(i > 0 && "border-t border-white/8")}>
                <button
                  type="button"
                  title={pick(r.task.desc, s.env)}
                  onClick={() => act((x) => startTask(x, r.id))}
                  className="group flex w-full items-center gap-2 px-2.5 py-2 text-left transition hover:bg-white/[0.08]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-white">{pick(r.task.button, s.env)}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/60">
                      <span>{r.days < 1 ? `${Math.max(1, Math.round(r.days * 24))} h` : `${r.days.toFixed(1)} days`}</span>
                      <span>{fmtMoney(r.cost)}</span>
                      {r.chance !== null && (
                        <span className="flex items-center gap-1.5">
                          <span className="h-1 w-12 overflow-hidden rounded-full bg-white/15">
                            <span className="block h-full rounded-full bg-[#eceae4]" style={{ width: `${r.chance * 100}%` }} />
                          </span>
                          {Math.round(r.chance * 100)}% chance
                        </span>
                      )}
                    </div>
                  </div>
                  <ArrowRight className="size-3.5 shrink-0 text-white/40 transition group-hover:translate-x-0.5 group-hover:text-white" />
                </button>
              </li>
            ))}
          </ul>
        )
      )}
      {limit && (
        <div className="border-t border-white/10 px-2.5 py-2">
          <div className="flex justify-between text-[11.5px]">
            <span className="text-white/60">Fishing time</span>
            <span className={cn("font-medium", limit.spent > limit.days ? "text-[#ff9d9d]" : "text-white")}>
              {limit.spent.toFixed(1)} of {limit.days.toFixed(1)} days
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className={cn("h-full rounded-full", limit.spent > limit.days ? "bg-[#ff6b6b]" : "bg-[#ffc14d]")} style={{ width: `${Math.min(1, limit.spent / Math.max(0.1, limit.days)) * 100}%` }} />
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-white/60">
            {limit.spent > limit.days ? "Past the economic limit: sidetracking is now the cheaper bet." : "Beyond this limit a sidetrack costs less than more fishing."} Chance of success {Math.round(chanceOf(s, "overshot") * 100)}% × sidetrack{" "}
            {fmtMoney(limit.sidetrack)} ÷ {fmtMoney(limit.rate)} per day.
          </p>
        </div>
      )}
      {f?.kind === "junk" && f.days > 0 && <div className="border-t border-white/10 px-2.5 py-2 text-[11.5px] text-white/60">{f.days.toFixed(1)} days spent on the junk so far.</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Situation trainer                                                   */
/* ------------------------------------------------------------------ */

export function Trainer({ s, act }: { s: FieldState; act: Act }) {
  const [open, setOpen] = useState(false);
  const can = canInject(s);
  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03]">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 px-3 py-2 text-left">
        <GraduationCap className="size-4 text-[#ff9a5c]" />
        <span className="flex-1 text-[12.5px] font-semibold text-white">Practise a problem</span>
        <ChevronDown className={cn("size-3.5 text-white/50 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-white/8 pb-1">
          <p className="px-3 pt-2 pb-1 text-[11.5px] leading-snug text-white/60">{can.ok ? "Throw a situation at the crew. It costs rig time but not your score." : can.reason}</p>
          {SITUATIONS.map((x) => (
            <button
              key={x.id}
              type="button"
              disabled={!can.ok}
              onClick={() => act((st) => inject(st, x.id))}
              className="block w-full px-3 py-1.5 text-left transition hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <div className="text-[12.5px] font-medium text-white">{x.name}</div>
              <div className="text-[11px] leading-snug text-white/55">{x.teaches}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Next well on the pad                                                */
/* ------------------------------------------------------------------ */

export function PadPlanner({ s, act, onPreview }: { s: FieldState; act: Act; onPreview: (id: PlanId | null) => void }) {
  const open = openPlans(s);
  const [sel, setSel] = useState<PlanId | null>(null);
  const plan = sel && open.some((p) => p.id === sel) ? PLANS[sel] : open[0];
  const wells = padWells(s);
  const last = wells[wells.length - 1];
  const k = plan.shoes[2] / Math.max(1, last.depth);
  // The first tree on the shelf includes the platform, so price the trees separately.
  const cost = (last.cost - taskCost(s, TASK.tree)) * k + taskCost({ ...s, wells }, TASK.tree);
  const skid = TASK.skid;
  const choose = (id: PlanId) => {
    setSel(id);
    onPreview(id);
  };
  return (
    <div className="rounded-lg border border-[#ff7a33]/35 bg-[#ff7a33]/[0.07] p-3">
      <div className="text-[13.5px] font-semibold text-white">Drill another well from this {s.env === "onshore" ? "cellar" : s.env === "shallow" ? "platform" : "template"}?</div>
      <p className="mt-1 text-[12px] leading-snug text-white/70">
        {last.name} is finished. Move the rig to an open slot, or release it below.
      </p>
      <div className="mt-2.5">
        <CellarMap s={s} selected={plan.id} onPick={choose} onHover={(id) => onPreview(id ?? sel)} />
      </div>
      <div className="mt-2.5 flex items-start gap-2">
        <span className="mt-1 h-3 w-1 shrink-0 rounded-full" style={{ background: plan.color }} />
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-white">{plan.name}</div>
          <div className="text-[11.5px] text-white/60">
            Slot {plan.slot} · {plan.profile}
          </div>
        </div>
      </div>
      <p className="mt-1.5 text-[12px] leading-snug text-white/70">{plan.blurb}</p>
      <dl className="mt-2 text-[11.5px]">
        {(
          [
            ["Total depth", `${num(mdOf(s, plan.shoes[2]))} ft MD`],
            ["Reach", `${num(plan.reach)} ft`],
            [plan.role === "injector" ? "Job" : "Inflow", plan.role === "injector" ? "pressure support" : `${plan.pi.toFixed(1)}× the first well`],
            ["Estimate", `${Math.round(last.days * k)} days, ${fmtMoney(cost)}`],
          ] as [string, string][]
        ).map(([a, b]) => (
          <div key={a} className="flex justify-between gap-2 border-t border-white/8 py-0.5">
            <dt className="text-white/50">{a}</dt>
            <dd className="text-right font-medium text-white">{b}</dd>
          </div>
        ))}
      </dl>
      <HudButton
        tone="accent"
        className="mt-3 w-full py-2"
        hint={pick(skid.desc, s.env)}
        onClick={() => {
          onPreview(null);
          act((x) => skidTo(x, plan.id));
        }}
      >
        <Wrench className="size-3.5" /> Move to slot {plan.slot} and drill ({fmtMoney(taskCost(s, skid))})
      </HudButton>
    </div>
  );
}

/** Table of the finished wells. */
export function PadWells({ s }: { s: FieldState }) {
  const wells = padWells(s);
  if (!wells.length) return null;
  return (
    <Section title={`Wells on the pad (${wells.length})`}>
      <div className="px-3 pb-3">
        <CellarMap s={s} />
        <table className="mt-2 w-full text-[11.5px]">
          <thead>
            <tr className="text-[10px] text-white/45">
              <th className="py-1 text-left font-medium">Well</th>
              <th className="py-1 text-left font-medium">Profile</th>
              <th className="py-1 text-right font-medium">ft MD</th>
              <th className="py-1 text-right font-medium">Days</th>
              <th className="py-1 text-right font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {wells.map((w) => (
              <tr key={w.name} className="border-t border-white/8">
                <td className="py-1 whitespace-nowrap text-white">
                  <span className="mr-1.5 inline-block h-2.5 w-1 rounded-full align-[-1px]" style={{ background: PLANS[w.plan].color }} />
                  {w.name}
                  {w.sidetracks.length > 0 && <span title="Sidetracked">{` ST${w.sidetracks.length}`}</span>}
                </td>
                <td className="py-1 text-white/65">{PLANS[w.plan].profile.split(" · ")[0]}</td>
                <td className="py-1 text-right font-mono text-white/70">{num(mdOf(s, w.depth))}</td>
                <td className="py-1 text-right font-mono text-white/70">{Math.round(w.days)}</td>
                <td className="py-1 text-right font-mono text-white/70">{fmtMoney(w.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
