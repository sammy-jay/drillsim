"use client";

import { useState, type ReactNode } from "react";
import { BellRing, CircleStop, Phone, Waves } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import {
  ANNULAR_FT,
  FLOW_ALARM,
  PVT_ALARM,
  RAM_FT,
  TIME_SCALE,
  closeBop,
  notify,
  openHcr,
  record,
  setHoist,
  startFlowCheck,
  stopPumps,
  stopRotation,
  type Gauges,
  type KickDrill,
} from "@/lib/training/kickDrill";

const f0 = (v: number) => Math.round(v).toLocaleString("en-US");

function Read({ label, value, unit, tone, wide }: { label: string; value: string; unit?: string; tone?: "alarm" | "warn" | "good"; wide?: boolean }) {
  return (
    <div className={cn("rounded-md border border-white/8 bg-black/50 px-2 py-1", wide && "col-span-2")}>
      <div className="text-[9.5px] font-semibold tracking-wider text-white/45 uppercase">{label}</div>
      <div className={cn("font-mono text-[15px] leading-tight font-semibold tabular-nums", tone === "alarm" ? "text-[#ff6b6b]" : tone === "warn" ? "text-[#ffc14d]" : tone === "good" ? "text-[#7fe7a2]" : "text-[#9fe0ff]")}>
        {value}
        {unit && <span className="ml-1 text-[10px] font-medium text-white/45">{unit}</span>}
      </div>
    </div>
  );
}

/** Analogue pressure gauge, as on the choke panel. */
function Dial({ label, value, max, sub }: { label: string; value: number; max: number; sub?: string }) {
  const a0 = -210;
  const a1 = 30;
  const k = Math.max(0, Math.min(1, value / max));
  const ang = ((a0 + (a1 - a0) * k) * Math.PI) / 180;
  const R = 34;
  const ticks = [];
  for (let i = 0; i <= 10; i++) {
    const a = ((a0 + ((a1 - a0) * i) / 10) * Math.PI) / 180;
    const r0 = i % 5 === 0 ? R - 7 : R - 4;
    ticks.push(<line key={i} x1={40 + Math.cos(a) * r0} y1={40 + Math.sin(a) * r0} x2={40 + Math.cos(a) * R} y2={40 + Math.sin(a) * R} stroke="#cfd6dc" strokeWidth={i % 5 === 0 ? 1.4 : 0.8} />);
  }
  return (
    <div className="flex flex-col items-center">
      <svg width={84} height={70} viewBox="0 0 80 66" role="img" aria-label={`${label}: ${Math.round(value)} psi`}>
        <circle cx={40} cy={40} r={38} fill="#0d1014" stroke="#3a4048" strokeWidth={2} />
        {ticks}
        <text x={40} y={56} textAnchor="middle" fontSize={7} fill="#8f98a0">
          0–{max} psi
        </text>
        <line x1={40} y1={40} x2={40 + Math.cos(ang) * (R - 4)} y2={40 + Math.sin(ang) * (R - 4)} stroke="#ff5a3c" strokeWidth={2} strokeLinecap="round" />
        <circle cx={40} cy={40} r={3} fill="#cfd6dc" />
      </svg>
      <div className="-mt-1 text-center">
        <div className="text-[9.5px] font-semibold tracking-wider text-white/50 uppercase">{label}</div>
        <div className="font-mono text-[14px] font-semibold text-white tabular-nums">{f0(value)}</div>
        {sub && <div className="text-[9.5px] text-white/40">{sub}</div>}
      </div>
    </div>
  );
}

/** Pit volume over the last few minutes, with the alarm line. */
function PitTrend({ hist, ref0 }: { hist: number[]; ref0: number }) {
  const W = 220;
  const H = 54;
  const lo = Math.min(ref0 - 2, ...hist);
  const hi = Math.max(ref0 + PVT_ALARM + 2, ...hist);
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H;
  const pts = hist.map((v, i) => `${(i / Math.max(1, hist.length - 1)) * W},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Pit volume trend">
      <line x1={0} x2={W} y1={y(ref0 + PVT_ALARM)} y2={y(ref0 + PVT_ALARM)} stroke="#ff6b6b" strokeDasharray="3 3" strokeWidth={1} />
      <line x1={0} x2={W} y1={y(ref0)} y2={y(ref0)} stroke="#ffffff" strokeOpacity={0.18} strokeWidth={1} />
      {hist.length > 1 && <polyline points={pts} fill="none" stroke="#9fe0ff" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Tool joints against the BOP elements below the rotary table. */
function SpaceOut({ joints, off }: { joints: number[]; off: number }) {
  const top = -10;
  const bot = 32;
  const H = 150;
  const y = (z: number) => ((z - top) / (bot - top)) * H;
  const danger = (z: number) => Math.abs(z - ANNULAR_FT) < 1.5 || Math.abs(z - RAM_FT) < 1.5;
  const above = joints.filter((z) => z <= 0).sort((a, b) => b - a)[0];
  const W = 132;
  return (
    <div className="flex w-[132px] flex-col gap-1">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Space-out: tool joints against the BOP" className="rounded-md bg-black/30">
        <rect x={0} y={y(0)} width={W} height={H - y(0)} fill="#11161b" />
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#cfd6dc" strokeWidth={1.2} />
        <text x={3} y={y(0) - 3} fontSize={8} fill="#9aa3ab">
          Rotary table
        </text>
        {[
          [ANNULAR_FT, "Annular", "#c47a2c"],
          [RAM_FT, "Pipe rams", "#b8301f"],
        ].map(([z, n, c]) => (
          <g key={n as string}>
            <rect x={14} y={y((z as number) - 1.2)} width={44} height={y((z as number) + 1.2) - y((z as number) - 1.2)} fill={c as string} opacity={0.75} rx={2} />
            <text x={62} y={y(z as number) + 3} fontSize={8} fill="#cfd6dc">
              {n as string}
            </text>
          </g>
        ))}
        <rect x={34} y={0} width={4} height={H} fill="#8d959c" />
        {joints.map((z, i) => (
          <rect key={i} x={30} y={y(z - 0.8)} width={12} height={y(z + 0.8) - y(z - 0.8)} rx={1.5} fill={danger(z) ? "#ff4d4d" : "#d9dee2"} stroke="#11161b" strokeWidth={0.6} />
        ))}
      </svg>
      <div className="text-[11px] leading-snug text-white/70">
        <div className="flex justify-between">
          Off bottom <span className="font-mono font-semibold text-white">{off.toFixed(1)} ft</span>
        </div>
        <div className="flex justify-between" title="Rig space-out: a tool joint 3–5 ft above the rotary keeps the joints clear of both BOP elements.">
          Joint above{" "}
          <span className={cn("font-mono font-semibold", above !== undefined && -above >= 3 && -above <= 5 ? "text-[#7fe7a2]" : "text-white")}>{above !== undefined ? `${(-above).toFixed(1)} ft` : "—"}</span>
        </div>
        <div className="mt-0.5 text-[10px] text-white/45">Aim for 3–5 ft above the rotary.</div>
      </div>
    </div>
  );
}

function Key({
  children,
  onClick,
  onHold,
  lamp,
  tone = "default",
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  onHold?: (down: boolean) => void;
  lamp?: "off" | "green" | "red" | "amber";
  tone?: "default" | "red" | "amber";
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={onHold ? () => onHold(true) : undefined}
      onPointerUp={onHold ? () => onHold(false) : undefined}
      onPointerLeave={onHold ? () => onHold(false) : undefined}
      className={cn(
        "relative flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11.5px] leading-tight font-bold tracking-wide uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_0_rgba(0,0,0,0.5)] transition select-none active:translate-y-px disabled:opacity-40",
        tone === "red" ? "border-[#ff8a8a]/30 bg-[#7a1d1d] text-white hover:bg-[#8f2424]" : tone === "amber" ? "border-[#ffd48a]/30 bg-[#6b4a12] text-white hover:bg-[#7d5716]" : "border-white/12 bg-[#20262d] text-white/90 hover:bg-[#2a323a]",
      )}
    >
      {lamp && (
        <span
          className={cn(
            "absolute top-1.5 right-1.5 size-2 rounded-full",
            lamp === "green" ? "bg-[#3ddc84] shadow-[0_0_6px_#3ddc84]" : lamp === "red" ? "bg-[#ff4d4d] shadow-[0_0_6px_#ff4d4d]" : lamp === "amber" ? "animate-pulse bg-[#ffb547] shadow-[0_0_6px_#ffb547]" : "bg-white/15",
          )}
        />
      )}
      {children}
    </button>
  );
}

export function DrillerConsole({ k, g, hist, onRecorded }: { k: KickDrill; g: Gauges; hist: number[]; onRecorded: () => void }) {
  const [form, setForm] = useState({ sidpp: "", sicp: "", kmw: "" });
  const live = k.phase === "drilling" || k.phase === "shut-in";
  const bopState = !k.bop ? "open" : k.bop.done === null ? "moving" : "closed";
  const pumping = g.flowIn > 20;
  const clock = Math.floor(k.t);
  const mm = String(Math.floor(clock / 60)).padStart(2, "0");
  const ss = String(clock % 60).padStart(2, "0");
  const ready = k.phase === "shut-in";
  const num = (v: string) => Number(v.replace(",", "."));
  const valid = ready && [form.sidpp, form.sicp, form.kmw].every((v) => v.trim() !== "" && Number.isFinite(num(v)));
  const tvd = k.final?.tvd ?? g.bitDepth;

  return (
    <div className="pointer-events-auto grid w-full max-w-[1500px] gap-2 rounded-2xl border border-white/10 bg-[#0a0d11]/88 p-2.5 text-white shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop-blur-md lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1.25fr)]">
      {/* Drilling parameters */}
      <section className="min-w-0">
        <div className="mb-1.5 flex items-center justify-between">
          <h3 className="text-[11px] font-bold tracking-wider text-white/60 uppercase">Drilling</h3>
          <span className="font-mono text-[10.5px] text-white/45" title={`The drill runs at ${TIME_SCALE}× real time`}>
            T+{mm}:{ss} · {TIME_SCALE}×
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <Read label="Bit depth" value={f0(g.bitDepth)} unit="ft" />
          <Read label="Hole depth" value={f0(g.depth)} unit="ft" />
          <Read label="ROP" value={g.rop.toFixed(0)} unit="ft/h" tone={g.rop > 70 ? "warn" : undefined} />
          <Read label="Hookload" value={f0(g.hookload)} unit="klb" />
          <Read label="WOB" value={g.wob.toFixed(0)} unit="klb" />
          <Read label="Rotary" value={g.rpm.toFixed(0)} unit="rpm" />
          <Read label="Torque" value={g.torque.toFixed(1)} unit="kft·lb" />
          <Read label="SPP" value={f0(g.spp)} unit="psi" />
          <Read label="Pumps" value={`${g.spm}`} unit="spm" />
        </div>
        <ul className="mt-2 max-h-[92px] space-y-0.5 overflow-y-auto pr-1 text-[11px] leading-snug">
          {k.log.slice(0, 6).map((l, i) => (
            <li key={`${l.t}-${i}`} className={cn("flex gap-1.5", i > 0 && "opacity-70", l.tone === "alarm" ? "text-[#ff8a8a]" : l.tone === "warn" ? "text-[#ffc14d]" : l.tone === "good" ? "text-[#7fe7a2]" : "text-white/80")}>
              <span className="shrink-0 font-mono text-white/35">{`${String(Math.floor(l.t / 60)).padStart(2, "0")}:${String(Math.floor(l.t % 60)).padStart(2, "0")}`}</span>
              {l.text}
            </li>
          ))}
        </ul>
      </section>

      {/* Returns and pits */}
      <section className="min-w-0">
        <div className="mb-1.5 flex items-center gap-2">
          <h3 className="text-[11px] font-bold tracking-wider text-white/60 uppercase">Returns & pits</h3>
          <span className={cn("ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold", g.pvtAlarm ? "animate-pulse bg-[#d03b3b] text-white" : "bg-white/8 text-white/40")}>
            <BellRing className="size-3" /> PVT
          </span>
          <span className={cn("flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold", g.flowAlarm ? "animate-pulse bg-[#d03b3b] text-white" : "bg-white/8 text-white/40")}>
            <Waves className="size-3" /> Flow
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <Read label="Flow in" value={f0(g.flowIn)} unit="gpm" />
          {pumping ? (
            <Read label="Flow out" value={g.flowOutPct.toFixed(0)} unit="%" tone={g.flowOutPct > 100 + FLOW_ALARM ? "alarm" : g.flowOutPct > 103 ? "warn" : undefined} />
          ) : (
            <Read label="Flow, pumps off" value={g.flowOffGpm.toFixed(0)} unit="gpm" tone={g.flowOffGpm > 2 ? "alarm" : "good"} />
          )}
          <Read label="Active pits" value={g.pit.toFixed(1)} unit="bbl" />
          <Read label="Gain / loss" value={`${g.gain >= 0 ? "+" : ""}${g.gain.toFixed(1)}`} unit="bbl" tone={g.gain >= PVT_ALARM ? "alarm" : g.gain > 2 ? "warn" : undefined} />
          <Read label="Total gas" value={g.gas.toFixed(0)} unit="units" />
          <Read label="Mud weight" value={g.mw.toFixed(1)} unit="ppg" />
        </div>
        <div className="mt-1.5 rounded-md border border-white/8 bg-black/50 px-2 pt-1">
          <div className="flex justify-between text-[9.5px] font-semibold tracking-wider text-white/45 uppercase">
            <span>Pit volume, last 3 min</span>
            <span className="text-[#ff8a8a]">alarm +{PVT_ALARM} bbl</span>
          </div>
          <PitTrend hist={hist} ref0={k.pitRef} />
        </div>
      </section>

      {/* Controls */}
      <section className="min-w-0">
        <div className="grid grid-cols-[minmax(0,1fr)_132px] gap-2">
          <div className="grid grid-cols-2 gap-1.5 content-start">
            <Key lamp={g.rpm > 5 ? "green" : "off"} disabled={!live || k.rpmCmd === 0} onClick={() => stopRotation(k)} title="Stop the top drive">
              <CircleStop className="size-3.5" /> Stop rotation
            </Key>
            <Key lamp={pumping ? "green" : "off"} disabled={!live || k.flowCmd === 0} onClick={() => stopPumps(k)} title="Stop the mud pumps">
              <CircleStop className="size-3.5" /> Stop pumps
            </Key>
            <Key lamp={k.hoist === 1 ? "amber" : "off"} disabled={!live} onHold={(d) => setHoist(k, d ? 1 : 0)} title="Hold to pick up on the drawworks">
              ▲ Pick up (hold)
            </Key>
            <Key lamp={k.hoist === -1 ? "amber" : "off"} disabled={!live} onHold={(d) => setHoist(k, d ? -1 : 0)} title="Hold to slack off">
              ▼ Slack off (hold)
            </Key>
            <Key lamp={k.flowCheck?.result === null ? "amber" : k.flowCheck ? (k.flowCheck.result! > 2 ? "red" : "green") : "off"} disabled={!live || k.phase === "shut-in"} onClick={() => startFlowCheck(k)} title="Watch the well with the pumps off">
              Flow check
            </Key>
            <Key lamp={k.steps.notify !== undefined ? "green" : "off"} disabled={!live} onClick={() => notify(k)} title="Call the toolpusher and company man">
              <Phone className="size-3.5" /> Toolpusher
            </Key>
          </div>
          <SpaceOut joints={g.joints} off={k.off} />
        </div>
        <div className="mt-2 rounded-lg border border-[#ff6b6b]/20 bg-[#1a0d0d]/70 p-1.5">
          <div className="mb-1 text-[10px] font-bold tracking-wider text-[#ff9a9a]/80 uppercase">BOP remote panel</div>
          <div className="grid grid-cols-3 gap-1.5">
            <Key tone="red" lamp={bopState === "closed" && k.bop?.kind === "annular" ? "red" : bopState === "moving" && k.bop?.kind === "annular" ? "amber" : "green"} disabled={!live || !!k.bop} onClick={() => closeBop(k, "annular")}>
              Close annular
            </Key>
            <Key tone="red" lamp={bopState === "closed" && k.bop?.kind === "ram" ? "red" : bopState === "moving" && k.bop?.kind === "ram" ? "amber" : "green"} disabled={!live || !!k.bop} onClick={() => closeBop(k, "ram")}>
              Close pipe rams
            </Key>
            <Key tone="amber" lamp={k.hcr ? "green" : "red"} disabled={!live || k.hcr} onClick={() => openHcr(k)}>
              Open HCR
            </Key>
          </div>
        </div>
      </section>

      {/* Shut-in readings */}
      {(k.phase === "shut-in" || k.phase === "done") && (
        <section className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-black/40 p-2 lg:col-span-3">
          <Dial label="Drill pipe (SIDPP)" value={g.sidpp} max={1500} />
          <Dial label="Casing (SICP)" value={g.sicp} max={1500} sub={k.hcr ? undefined : "HCR closed"} />
          <div className="min-w-[220px] flex-1 text-[12px] text-white/75">
            <div className="font-semibold text-white">Record the shut-in data when the gauges stop rising</div>
            <div className="mt-0.5">
              Pit gain at shut-in <span className="font-mono font-semibold text-white">{k.gainAtShut?.toFixed(1)} bbl</span> · Bit TVD{" "}
              <span className="font-mono font-semibold text-white">{f0(tvd)} ft</span> · Mud <span className="font-mono font-semibold text-white">{g.mw.toFixed(1)} ppg</span>
            </div>
            <div className="mt-0.5 text-[11px] text-white/50">Kill mud weight = MW + SIDPP ÷ (0.052 × TVD), rounded up to the next 0.1 ppg.</div>
          </div>
          <form
            className="flex flex-wrap items-end gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!valid) return;
              record(k, { sidpp: num(form.sidpp), sicp: num(form.sicp), kmw: num(form.kmw) });
              onRecorded();
            }}
          >
            {(
              [
                ["sidpp", "SIDPP", "psi"],
                ["sicp", "SICP", "psi"],
                ["kmw", "Kill mud", "ppg"],
              ] as const
            ).map(([id, label, unit]) => (
              <label key={id} className="flex flex-col text-[10px] font-semibold tracking-wider text-white/50 uppercase">
                {label} ({unit})
                <input
                  inputMode="decimal"
                  value={form[id]}
                  disabled={!ready}
                  onChange={(e) => setForm((f) => ({ ...f, [id]: e.target.value }))}
                  className="mt-0.5 h-9 w-24 rounded-md border border-white/15 bg-black/60 px-2 font-mono text-[14px] text-white outline-none focus:border-[#ff9a5c]"
                />
              </label>
            ))}
            <button type="submit" disabled={!valid} className="h-9 rounded-md bg-[#ff7a33] px-3 text-[12.5px] font-bold text-[#160a03] disabled:opacity-40">
              Record & finish
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
