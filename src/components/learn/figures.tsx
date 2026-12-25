/* Original schematic diagrams used in lessons. Pure SVG, theme-aware. */
import type { ReactNode } from "react";
import type { FigureId } from "@/lib/learn/types";

const T = ({ x, y, children, a = "middle", s = 11, w = 500, c = "var(--ink)" }: { x: number; y: number; children: ReactNode; a?: "start" | "middle" | "end"; s?: number; w?: number; c?: string }) => (
  <text x={x} y={y} textAnchor={a} style={{ fill: c, fontSize: s, fontWeight: w }}>
    {children}
  </text>
);

const Box = ({ x, y, w, h, fill, stroke = "var(--line-strong)", r = 8 }: { x: number; y: number; w: number; h: number; fill: string; stroke?: string; r?: number }) => (
  <rect x={x} y={y} width={w} height={h} rx={r} style={{ fill, stroke }} strokeWidth={1.2} />
);

const Arrow = ({ x1, y1, x2, y2, c = "var(--ink-3)", dash }: { x1: number; y1: number; x2: number; y2: number; c?: string; dash?: string }) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - 8 * Math.cos(a - 0.45);
  const hy = y2 - 8 * Math.sin(a - 0.45);
  const kx = x2 - 8 * Math.cos(a + 0.45);
  const ky = y2 - 8 * Math.sin(a + 0.45);
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: c }} strokeWidth={1.8} strokeDasharray={dash} />
      <path d={`M${x2},${y2} L${hx.toFixed(1)},${hy.toFixed(1)} L${kx.toFixed(1)},${ky.toFixed(1)} Z`} style={{ fill: c }} />
    </g>
  );
};

function ValueChain() {
  const seg = [
    { x: 20, t: "UPSTREAM", c: "var(--series-1)", items: ["Explore", "Appraise", "Develop", "Produce"] },
    { x: 205, t: "MIDSTREAM", c: "var(--series-3)", items: ["Gather & process", "Pipelines & ships", "Storage", "LNG"] },
    { x: 390, t: "DOWNSTREAM", c: "var(--series-2)", items: ["Refining", "Petrochemicals", "Distribution", "Retail"] },
  ];
  return (
    <svg viewBox="0 0 570 220">
      {seg.map((s, i) => (
        <g key={s.t}>
          <Box x={s.x} y={20} w={160} h={180} fill="var(--panel-2)" />
          <rect x={s.x} y={20} width={160} height={34} rx={8} style={{ fill: s.c }} opacity={0.9} />
          <T x={s.x + 80} y={42} c="#fff" w={700} s={12}>
            {s.t}
          </T>
          {s.items.map((it, j) => (
            <g key={it}>
              <rect x={s.x + 14} y={66 + j * 32} width={132} height={24} rx={6} style={{ fill: "var(--panel)", stroke: "var(--line)" }} />
              <T x={s.x + 80} y={82 + j * 32} s={11}>
                {it}
              </T>
            </g>
          ))}
          {i < 2 && <Arrow x1={s.x + 162} y1={110} x2={s.x + 183} y2={110} c="var(--accent)" />}
        </g>
      ))}
    </svg>
  );
}

function PetroleumSystem() {
  return (
    <svg viewBox="0 0 570 260">
      <rect x={0} y={0} width={570} height={40} style={{ fill: "var(--panel-2)" }} />
      <T x={20} y={26} a="start" s={11} c="var(--ink-3)">Surface</T>
      {/* layers folded into an anticline */}
      <path d="M0,120 Q285,30 570,120 L570,150 Q285,60 0,150 Z" style={{ fill: "var(--lith-shale)" }} opacity={0.9} />
      <path d="M0,150 Q285,60 570,150 L570,185 Q285,95 0,185 Z" style={{ fill: "var(--lith-sand)" }} />
      <path d="M0,185 Q285,95 570,185 L570,260 L0,260 Z" style={{ fill: "var(--lith-shale)" }} opacity={0.6} />
      <path d="M0,225 Q285,150 570,225 L570,260 L0,260 Z" style={{ fill: "var(--lith-clay)" }} opacity={0.95} />
      {/* hydrocarbons in crest */}
      <path d="M200,118 Q285,72 370,118 Q285,100 200,118 Z" style={{ fill: "var(--series-2)" }} opacity={0.85} />
      <path d="M170,132 Q285,82 400,132 Q285,112 170,132 Z" style={{ fill: "var(--series-4)" }} opacity={0.9} />
      <Arrow x1={90} y1={225} x2={150} y2={165} c="var(--series-2)" dash="4 3" />
      <Arrow x1={480} y1={225} x2={420} y2={165} c="var(--series-2)" dash="4 3" />
      <T x={285} y={70} s={11} w={600}>Seal (cap rock)</T>
      <T x={285} y={128} s={10.5} w={700} c="var(--ink)">Gas over oil — trap</T>
      <T x={520} y={176} a="end" s={11} w={600}>Reservoir</T>
      <T x={285} y={246} s={11} w={600}>Mature source rock</T>
      <T x={60} y={208} a="start" s={10} c="var(--ink-2)">migration</T>
    </svg>
  );
}

function TrapTypes() {
  const W = 135;
  const panel = (i: number, title: string, body: ReactNode) => (
    <g key={title} transform={`translate(${8 + i * (W + 6)},10)`}>
      <rect width={W} height={170} rx={8} style={{ fill: "var(--panel-2)", stroke: "var(--line)" }} />
      <g>{body}</g>
      <T x={W / 2} y={162} s={11} w={600}>{title}</T>
    </g>
  );
  return (
    <svg viewBox="0 0 570 190">
      {panel(0, "Anticline", (
        <g>
          <path d={`M8,110 Q67,40 127,110 L127,124 Q67,54 8,124 Z`} style={{ fill: "var(--lith-sand)" }} />
          <path d={`M8,96 Q67,26 127,96 L127,110 Q67,40 8,110 Z`} style={{ fill: "var(--lith-shale)" }} />
          <path d={`M42,92 Q67,62 92,92 Q67,80 42,92 Z`} style={{ fill: "var(--series-2)" }} />
        </g>
      ))}
      {panel(1, "Fault", (
        <g>
          <path d="M8,70 L66,60 L66,82 L8,92 Z" style={{ fill: "var(--lith-sand)" }} />
          <path d="M8,56 L66,46 L66,60 L8,70 Z" style={{ fill: "var(--lith-shale)" }} />
          <path d="M72,98 L127,88 L127,110 L72,120 Z" style={{ fill: "var(--lith-sand)" }} />
          <path d="M66,30 L80,140" style={{ stroke: "var(--ink)" }} strokeWidth={2} />
          <path d="M40,66 L66,61 L66,74 L44,78 Z" style={{ fill: "var(--series-2)" }} />
          <path d="M66,82 L72,82 L72,140 L66,140" style={{ fill: "var(--lith-shale)" }} />
        </g>
      ))}
      {panel(2, "Pinch-out", (
        <g>
          <path d="M8,108 L127,74 L127,88 L8,122 Z" style={{ fill: "var(--lith-shale)" }} />
          <path d="M8,94 L100,68 L8,108 Z" style={{ fill: "var(--lith-sand)" }} />
          <path d="M60,79 L100,68 L64,86 Z" style={{ fill: "var(--series-2)" }} />
          <path d="M8,94 L127,60 L127,74 L8,108" style={{ fill: "var(--lith-shale)", opacity: 0.4 }} />
        </g>
      ))}
      {panel(3, "Salt dome", (
        <g>
          <path d="M52,140 Q48,70 67,40 Q86,70 82,140 Z" style={{ fill: "var(--lith-salt)", stroke: "var(--line-strong)" }} />
          <path d="M8,110 L50,80 L50,92 L8,122 Z" style={{ fill: "var(--lith-sand)" }} />
          <path d="M127,110 L84,80 L84,92 L127,122 Z" style={{ fill: "var(--lith-sand)" }} />
          <path d="M36,90 L50,80 L50,88 L40,94 Z" style={{ fill: "var(--series-2)" }} />
          <path d="M98,90 L84,80 L84,88 L94,94 Z" style={{ fill: "var(--series-2)" }} />
          <T x={67} y={100} s={9.5} c="var(--ink-2)">salt</T>
        </g>
      ))}
    </svg>
  );
}

function RigSystems() {
  const tag = (x: number, y: number, label: string, c: string) => (
    <g>
      <rect x={x} y={y} width={120} height={24} rx={12} style={{ fill: c }} opacity={0.92} />
      <T x={x + 60} y={y + 16} c="#fff" s={11} w={700}>{label}</T>
    </g>
  );
  return (
    <svg viewBox="0 0 570 300">
      <line x1={0} y1={250} x2={570} y2={250} style={{ stroke: "var(--ink-3)" }} />
      {/* mast */}
      <path d="M245,240 L275,30 L295,30 L325,240" fill="none" style={{ stroke: "var(--ink-2)" }} strokeWidth={2} />
      <path d="M255,170 L315,170 M262,120 L308,120 M268,75 L302,75" style={{ stroke: "var(--ink-3)" }} />
      <rect x={225} y={230} width={120} height={12} rx={2} style={{ fill: "var(--panel-3)", stroke: "var(--ink-3)" }} />
      <rect x={278} y={55} width={14} height={30} rx={3} style={{ fill: "var(--accent)" }} />
      <line x1={285} y1={85} x2={285} y2={290} style={{ stroke: "var(--ink-2)" }} strokeWidth={3} />
      {/* drawworks */}
      <rect x={330} y={215} width={40} height={16} rx={3} style={{ fill: "var(--panel-3)", stroke: "var(--ink-3)" }} />
      {/* BOP */}
      <rect x={274} y={252} width={22} height={26} rx={3} style={{ fill: "var(--series-8)" }} opacity={0.85} />
      {/* pumps & pits */}
      <rect x={60} y={222} width={70} height={26} rx={4} style={{ fill: "var(--panel-3)", stroke: "var(--ink-3)" }} />
      <T x={95} y={239} s={10}>Mud pumps</T>
      <rect x={140} y={226} width={60} height={22} rx={4} style={{ fill: "var(--series-1)" }} opacity={0.35} />
      <T x={170} y={241} s={10}>Pits</T>
      <rect x={430} y={222} width={80} height={26} rx={4} style={{ fill: "var(--panel-3)", stroke: "var(--ink-3)" }} />
      <T x={470} y={239} s={10}>Engines</T>
      <path d="M130,235 L150,235 M130,232 Q200,200 278,70" fill="none" style={{ stroke: "var(--series-1)" }} strokeDasharray="4 3" strokeWidth={1.5} />
      {tag(20, 30, "Power", "var(--series-4)")}
      {tag(20, 68, "Hoisting", "var(--series-7)")}
      {tag(20, 106, "Rotating", "var(--accent)")}
      {tag(20, 144, "Circulating", "var(--series-1)")}
      {tag(20, 182, "Well control", "var(--series-8)")}
      <Arrow x1={145} y1={42} x2={430} y2={232} c="var(--series-4)" dash="3 4" />
      <Arrow x1={145} y1={80} x2={330} y2={220} c="var(--series-7)" dash="3 4" />
      <Arrow x1={145} y1={118} x2={274} y2={70} c="var(--accent)" dash="3 4" />
      <Arrow x1={145} y1={194} x2={272} y2={262} c="var(--series-8)" dash="3 4" />
      <T x={300} y={50} a="start" s={10} c="var(--ink-2)">Top drive</T>
      <T x={375} y={210} a="start" s={10} c="var(--ink-2)">Drawworks</T>
      <T x={300} y={270} a="start" s={10} c="var(--ink-2)">BOP</T>
    </svg>
  );
}

function Circulation() {
  const steps = ["Pits", "Pumps", "Standpipe", "Top drive", "Drill string", "Bit", "Annulus", "Flowline", "Shakers", "Degasser / solids control"];
  const r = 110;
  const cx = 285;
  const cy = 140;
  return (
    <svg viewBox="0 0 570 290">
      <circle cx={cx} cy={cy} r={r} fill="none" style={{ stroke: "var(--series-1)" }} strokeWidth={2} strokeDasharray="6 5" />
      {steps.map((s, i) => {
        const a = (i / steps.length) * Math.PI * 2 - Math.PI / 2;
        const x = Math.round(cx + r * Math.cos(a));
        const y = Math.round(cy + r * Math.sin(a));
        const tx = Math.round(cx + (r + 18) * Math.cos(a));
        const ty = Math.round(cy + (r + 18) * Math.sin(a));
        return (
          <g key={s}>
            <circle cx={x} cy={y} r={14} style={{ fill: i === 5 ? "var(--accent)" : "var(--panel)", stroke: "var(--series-1)" }} strokeWidth={2} />
            <T x={x} y={y + 4} s={10.5} w={700}>{i + 1}</T>
            <T x={tx + (Math.cos(a) > 0.2 ? 14 : Math.cos(a) < -0.2 ? -14 : 0)} y={ty + (Math.sin(a) > 0.5 ? 14 : Math.sin(a) < -0.5 ? -6 : 4)} a={Math.cos(a) > 0.2 ? "start" : Math.cos(a) < -0.2 ? "end" : "middle"} s={11}>
              {s}
            </T>
          </g>
        );
      })}
      <T x={cx} y={cy - 6} s={12} w={700}>Mud circulation</T>
      <T x={cx} y={cy + 12} s={10.5} c="var(--ink-3)">continuous loop</T>
    </svg>
  );
}

function PressureWindow() {
  const X = (ppg: number) => 70 + (ppg - 8) * 52;
  const Y = (d: number) => 30 + d * 0.022;
  const pp = [[8.6, 0], [8.8, 4000], [9.2, 7000], [11.5, 9500], [12.6, 11000]];
  const fg = [[11.5, 0], [13.2, 4000], [14.4, 7000], [15.4, 9500], [16.0, 11000]];
  const line = (pts: number[][]) => pts.map(([v, d], i) => `${i ? "L" : "M"}${X(v)},${Y(d)}`).join("");
  const area = `${line(pp.map(([v, d]) => [v + 0.3, d]))} ${fg.slice().reverse().map(([v, d]) => `L${X(v - 0.5)},${Y(d)}`).join("")} Z`;
  return (
    <svg viewBox="0 0 570 290">
      <path d={area} style={{ fill: "var(--series-1)" }} opacity={0.12} />
      <path d={line(pp)} fill="none" style={{ stroke: "var(--series-1)" }} strokeWidth={2.5} />
      <path d={line(fg)} fill="none" style={{ stroke: "var(--series-2)" }} strokeWidth={2.5} />
      <path d={`M${X(9.4)},${Y(0)} L${X(9.4)},${Y(7300)} L${X(12.4)},${Y(7300)} L${X(12.4)},${Y(11000)}`} fill="none" style={{ stroke: "var(--ink)" }} strokeWidth={2} />
      <line x1={70} x2={560} y1={Y(7300)} y2={Y(7300)} style={{ stroke: "var(--ink-3)" }} strokeDasharray="4 4" />
      <T x={555} y={Y(7300) - 6} a="end" s={10} c="var(--ink-2)">casing shoe</T>
      <line x1={70} x2={70} y1={30} y2={272} style={{ stroke: "var(--chart-axis)" }} />
      <line x1={70} x2={560} y1={30} y2={30} style={{ stroke: "var(--chart-axis)" }} />
      {[9, 11, 13, 15, 17].map((v) => (
        <T key={v} x={X(v)} y={22} s={10} c="var(--ink-3)">{v}</T>
      ))}
      {[0, 3000, 6000, 9000].map((d) => (
        <T key={d} x={62} y={Y(d) + 4} a="end" s={10} c="var(--ink-3)">{d.toLocaleString("en-US")}</T>
      ))}
      <T x={X(12.75)} y={Y(10500)} a="start" s={11} w={600} c="var(--series-1)">Pore pressure</T>
      <T x={X(13.6)} y={Y(3200)} a="start" s={11} w={600} c="var(--series-2)">Fracture gradient</T>
      <T x={X(10.6)} y={Y(5400)} s={11} w={600}>Mud weight</T>
      <T x={X(11)} y={Y(10300)} s={10.5} c="var(--ink-2)">usable window</T>
      <T x={560} y={286} a="end" s={10} c="var(--ink-3)">EMW (ppg) · depth (ft)</T>
    </svg>
  );
}

function CasingProgram() {
  const cx = 200;
  const strings = [
    { od: 70, shoe: 50, label: "Conductor" },
    { od: 54, shoe: 110, label: "Surface casing" },
    { od: 40, shoe: 185, label: "Intermediate casing" },
    { od: 28, shoe: 255, label: "Production liner" },
  ];
  return (
    <svg viewBox="0 0 570 290">
      <line x1={40} x2={530} y1={20} y2={20} style={{ stroke: "var(--ink-3)" }} />
      {strings.map((s, i) => (
        <g key={s.label}>
          <rect x={cx - s.od - 6} y={i === 3 ? strings[2].shoe - 30 : 20} width={6} height={s.shoe - (i === 3 ? strings[2].shoe - 30 : 20)} style={{ fill: "var(--ink-3)" }} opacity={0.28} />
          <rect x={cx + s.od} y={i === 3 ? strings[2].shoe - 30 : 20} width={6} height={s.shoe - (i === 3 ? strings[2].shoe - 30 : 20)} style={{ fill: "var(--ink-3)" }} opacity={0.28} />
          <line x1={cx - s.od} x2={cx - s.od} y1={i === 3 ? strings[2].shoe - 30 : 20} y2={s.shoe} style={{ stroke: "var(--ink)" }} strokeWidth={2.5} />
          <line x1={cx + s.od} x2={cx + s.od} y1={i === 3 ? strings[2].shoe - 30 : 20} y2={s.shoe} style={{ stroke: "var(--ink)" }} strokeWidth={2.5} />
          <path d={`M${cx - s.od},${s.shoe} l-7,0 l7,-9 Z M${cx + s.od},${s.shoe} l7,0 l-7,-9 Z`} style={{ fill: "var(--ink)" }} />
          <line x1={cx + s.od + 10} x2={330} y1={s.shoe - 4} y2={s.shoe - 4} style={{ stroke: "var(--line-strong)" }} strokeDasharray="3 3" />
          <T x={336} y={s.shoe} a="start" s={11.5} w={600}>{s.label}</T>
        </g>
      ))}
      <path d={`M${cx - 22},255 Q${cx - 24},270 ${cx - 22},284 M${cx + 22},255 Q${cx + 24},270 ${cx + 22},284`} fill="none" style={{ stroke: "var(--ink-3)" }} strokeDasharray="3 3" />
      <T x={336} y={282} a="start" s={11} c="var(--ink-2)">Open hole / reservoir</T>
      <rect x={336} y={36} width={12} height={10} style={{ fill: "var(--ink-3)" }} opacity={0.28} />
      <T x={354} y={45} a="start" s={10.5} c="var(--ink-2)">cement</T>
    </svg>
  );
}

function BopStack() {
  const x = 230;
  const comp = [
    { y: 40, h: 46, label: "Annular preventer", c: "var(--series-7)" },
    { y: 92, h: 30, label: "Blind / shear rams", c: "var(--series-8)" },
    { y: 128, h: 30, label: "Pipe rams (upper)", c: "var(--series-1)" },
    { y: 164, h: 30, label: "Pipe rams (lower)", c: "var(--series-1)" },
  ];
  return (
    <svg viewBox="0 0 570 280">
      {comp.map((c) => (
        <g key={c.label}>
          <rect x={x} y={c.y} width={110} height={c.h} rx={6} style={{ fill: c.c }} opacity={0.85} />
          <line x1={x + 112} x2={380} y1={c.y + c.h / 2} y2={c.y + c.h / 2} style={{ stroke: "var(--line-strong)" }} strokeDasharray="3 3" />
          <T x={386} y={c.y + c.h / 2 + 4} a="start" s={11.5} w={600}>{c.label}</T>
        </g>
      ))}
      <rect x={x + 45} y={20} width={20} height={240} style={{ fill: "var(--panel)", stroke: "var(--ink-3)" }} />
      <rect x={x} y={200} width={110} height={30} rx={4} style={{ fill: "var(--panel-3)", stroke: "var(--ink-3)" }} />
      <T x={x + 55} y={220} s={10.5}>Wellhead spool</T>
      <line x1={x} x2={120} y1={145} y2={145} style={{ stroke: "var(--series-2)" }} strokeWidth={3} />
      <line x1={x + 110} x2={x + 110} y1={145} y2={145} />
      <T x={120} y={137} a="start" s={11} w={600}>Choke line → choke manifold</T>
      <line x1={x} x2={120} y1={180} y2={180} style={{ stroke: "var(--series-3)" }} strokeWidth={3} />
      <T x={120} y={196} a="start" s={11} w={600}>Kill line ← pumps</T>
      <T x={x + 55} y={14} s={10.5} c="var(--ink-3)">bore</T>
    </svg>
  );
}

function BowTie() {
  const threats = ["Swabbing on trips", "Insufficient mud weight", "Lost circulation"];
  const cons = ["Blowout", "Fire / explosion", "Injury & pollution"];
  return (
    <svg viewBox="0 0 570 240">
      <circle cx={285} cy={120} r={40} style={{ fill: "var(--accent)" }} />
      <T x={285} y={116} c="var(--accent-ink)" s={11} w={700}>Loss of</T>
      <T x={285} y={131} c="var(--accent-ink)" s={11} w={700}>well control</T>
      {threats.map((t, i) => (
        <g key={t}>
          <Box x={8} y={30 + i * 66} w={118} h={44} fill="var(--panel-2)" />
          <T x={67} y={57 + i * 66} s={10.5}>{t}</T>
          <line x1={126} y1={52 + i * 66} x2={245} y2={120} style={{ stroke: "var(--ink-3)" }} />
          <rect x={170} y={52 + i * 66 + (120 - 52 - i * 66) * 0.37 - 10} width={10} height={20} style={{ fill: "var(--series-1)" }} />
          <rect x={200} y={52 + i * 66 + (120 - 52 - i * 66) * 0.63 - 10} width={10} height={20} style={{ fill: "var(--series-1)" }} />
        </g>
      ))}
      {cons.map((t, i) => (
        <g key={t}>
          <Box x={444} y={30 + i * 66} w={118} h={44} fill="var(--panel-2)" />
          <T x={503} y={57 + i * 66} s={10.5}>{t}</T>
          <line x1={325} y1={120} x2={444} y2={52 + i * 66} style={{ stroke: "var(--ink-3)" }} />
          <rect x={360} y={120 + (52 + i * 66 - 120) * 0.3 - 10} width={10} height={20} style={{ fill: "var(--series-3)" }} />
          <rect x={395} y={120 + (52 + i * 66 - 120) * 0.6 - 10} width={10} height={20} style={{ fill: "var(--series-3)" }} />
        </g>
      ))}
      <T x={160} y={228} s={11} w={600} c="var(--series-1)">Preventive barriers</T>
      <T x={410} y={228} s={11} w={600} c="var(--series-3)">Recovery barriers</T>
      <T x={67} y={18} s={10.5} c="var(--ink-3)">Threats</T>
      <T x={503} y={18} s={10.5} c="var(--ink-3)">Consequences</T>
    </svg>
  );
}

function WellProfiles() {
  const panel = (i: number, title: string, d: string) => (
    <g key={title} transform={`translate(${10 + i * 140},10)`}>
      <rect width={130} height={220} rx={8} style={{ fill: "var(--panel-2)", stroke: "var(--line)" }} />
      <line x1={10} x2={120} y1={20} y2={20} style={{ stroke: "var(--ink-3)" }} />
      <path d={d} fill="none" style={{ stroke: "var(--series-1)" }} strokeWidth={3} strokeLinecap="round" />
      <T x={65} y={212} s={11.5} w={600}>{title}</T>
    </g>
  );
  return (
    <svg viewBox="0 0 570 240">
      {panel(0, "Vertical", "M30,20 L30,180")}
      {panel(1, "J · build & hold", "M25,20 L25,70 Q27,100 50,120 L105,180")}
      {panel(2, "S · build-hold-drop", "M25,20 L25,55 Q28,80 50,95 L80,125 Q98,145 98,180")}
      {panel(3, "Horizontal", "M22,20 L22,90 Q24,150 70,158 L122,158")}
    </svg>
  );
}

function UTube() {
  return (
    <svg viewBox="0 0 570 280">
      <rect x={200} y={40} width={36} height={210} style={{ fill: "var(--series-1)" }} opacity={0.3} />
      <rect x={170} y={40} width={96} height={220} rx={6} fill="none" style={{ stroke: "var(--ink)" }} strokeWidth={2} />
      <rect x={200} y={40} width={36} height={210} fill="none" style={{ stroke: "var(--ink-2)" }} strokeWidth={2} />
      <rect x={172} y={42} width={26} height={160} style={{ fill: "var(--series-1)" }} opacity={0.3} />
      <rect x={238} y={42} width={26} height={160} style={{ fill: "var(--series-1)" }} opacity={0.3} />
      <rect x={172} y={202} width={26} height={56} style={{ fill: "var(--series-2)" }} opacity={0.75} />
      <rect x={238} y={202} width={26} height={56} style={{ fill: "var(--series-2)" }} opacity={0.75} />
      <circle cx={218} cy={20} r={14} style={{ fill: "var(--panel)", stroke: "var(--ink)" }} />
      <T x={218} y={24} s={9.5} w={700}>DP</T>
      <circle cx={300} cy={60} r={14} style={{ fill: "var(--panel)", stroke: "var(--ink)" }} />
      <T x={300} y={64} s={9.5} w={700}>CSG</T>
      <line x1={266} y1={60} x2={286} y2={60} style={{ stroke: "var(--ink)" }} strokeWidth={2} />
      <T x={240} y={20} a="start" s={11} w={600}>SIDPP — clean mud in drill pipe</T>
      <T x={320} y={64} a="start" s={11} w={600}>SICP — annulus holds lighter influx</T>
      <T x={290} y={235} a="start" s={11} c="var(--ink-2)">Influx (gas) around the BHA</T>
      <line x1={266} y1={230} x2={286} y2={230} style={{ stroke: "var(--line-strong)" }} />
      <T x={218} y={275} s={11} c="var(--ink-2)">Formation pressure = SIDPP + mud hydrostatic</T>
    </svg>
  );
}

function Completion() {
  const cx = 210;
  return (
    <svg viewBox="0 0 570 300">
      <rect x={cx - 34} y={6} width={68} height={50} rx={6} style={{ fill: "var(--series-3)" }} opacity={0.8} />
      <T x={cx} y={36} s={10.5} w={700} c="#fff">Tree</T>
      <line x1={cx - 50} x2={cx - 50} y1={60} y2={280} style={{ stroke: "var(--ink)" }} strokeWidth={3} />
      <line x1={cx + 50} x2={cx + 50} y1={60} y2={280} style={{ stroke: "var(--ink)" }} strokeWidth={3} />
      <line x1={cx - 14} x2={cx - 14} y1={56} y2={225} style={{ stroke: "var(--series-1)" }} strokeWidth={3} />
      <line x1={cx + 14} x2={cx + 14} y1={56} y2={225} style={{ stroke: "var(--series-1)" }} strokeWidth={3} />
      <rect x={cx - 18} y={95} width={36} height={18} rx={3} style={{ fill: "var(--series-8)" }} opacity={0.85} />
      <rect x={cx - 48} y={185} width={96} height={18} rx={3} style={{ fill: "var(--series-7)" }} opacity={0.85} />
      {[238, 252, 266].map((y) => (
        <g key={y}>
          <line x1={cx + 50} x2={cx + 78} y1={y} y2={y} style={{ stroke: "var(--series-2)" }} strokeWidth={3} />
          <line x1={cx - 78} x2={cx - 50} y1={y} y2={y} style={{ stroke: "var(--series-2)" }} strokeWidth={3} />
        </g>
      ))}
      <rect x={cx - 120} y={230} width={240} height={45} style={{ fill: "var(--lith-sand)" }} opacity={0.35} />
      {[
        [104, "Safety valve (SCSSV)"],
        [194, "Packer"],
        [150, "Production tubing"],
        [255, "Perforations into reservoir"],
        [80, "Production casing"],
      ].map(([y, l]) => (
        <g key={l as string}>
          <line x1={cx + 60} x2={330} y1={y as number} y2={y as number} style={{ stroke: "var(--line-strong)" }} strokeDasharray="3 3" />
          <T x={336} y={(y as number) + 4} a="start" s={11.5} w={600}>{l}</T>
        </g>
      ))}
    </svg>
  );
}

function Distillation() {
  const cuts = [
    ["Gases (LPG)", "< 30 °C"],
    ["Naphtha → gasoline", "30–180 °C"],
    ["Kerosene → jet fuel", "180–240 °C"],
    ["Gas oil → diesel", "240–350 °C"],
    ["Residue → vacuum unit", "> 350 °C"],
  ];
  return (
    <svg viewBox="0 0 570 280">
      <rect x={160} y={20} width={90} height={240} rx={40} style={{ fill: "var(--panel-2)", stroke: "var(--ink-2)" }} strokeWidth={2} />
      {cuts.map(([n, t], i) => {
        const y = 50 + i * 48;
        return (
          <g key={n}>
            <line x1={170} x2={240} y1={y + 12} y2={y + 12} style={{ stroke: "var(--line-strong)" }} />
            <Arrow x1={250} y1={y} x2={320} y2={y} c="var(--series-1)" />
            <T x={328} y={y + 4} a="start" s={11.5} w={600}>{n}</T>
            <T x={540} y={y + 4} a="end" s={10.5} c="var(--ink-3)">{t}</T>
          </g>
        );
      })}
      <Arrow x1={40} y1={230} x2={158} y2={230} c="var(--accent)" />
      <T x={40} y={220} a="start" s={11} w={600}>Heated crude</T>
      <T x={205} y={275} s={10.5} c="var(--ink-3)">hotter at bottom</T>
    </svg>
  );
}

function Ipr() {
  const X = (q: number) => 60 + q * 0.2;
  const Y = (p: number) => 250 - p * 0.07;
  const ipr = Array.from({ length: 21 }, (_, i) => {
    const pwf = 3000 - i * 150;
    const q = 2400 * (1 - 0.2 * (pwf / 3000) - 0.8 * (pwf / 3000) ** 2);
    return [q, pwf];
  });
  const tpr = Array.from({ length: 21 }, (_, i) => {
    const q = i * 120;
    return [q, 900 + 0.00025 * q * q + 0.15 * q];
  });
  const line = (pts: number[][]) => pts.map(([q, p], i) => `${i ? "L" : "M"}${X(q).toFixed(1)},${Y(p).toFixed(1)}`).join("");
  return (
    <svg viewBox="0 0 570 280">
      <line x1={60} x2={60} y1={30} y2={250} style={{ stroke: "var(--chart-axis)" }} />
      <line x1={60} x2={560} y1={250} y2={250} style={{ stroke: "var(--chart-axis)" }} />
      <path d={line(ipr)} fill="none" style={{ stroke: "var(--series-1)" }} strokeWidth={2.5} />
      <path d={line(tpr)} fill="none" style={{ stroke: "var(--series-2)" }} strokeWidth={2.5} />
      <circle cx={X(1540)} cy={Y(1680)} r={6} style={{ fill: "var(--accent)", stroke: "var(--panel)" }} strokeWidth={2} />
      <T x={X(1540) + 10} y={Y(1680) - 8} a="start" s={11} w={700}>Operating point</T>
      <T x={X(250)} y={Y(2950)} a="start" s={11} w={600} c="var(--series-1)">Inflow (IPR)</T>
      <T x={X(2000)} y={Y(2450)} a="end" s={11} w={600} c="var(--series-2)">Outflow (tubing)</T>
      <T x={560} y={272} a="end" s={10.5} c="var(--ink-3)">Rate →</T>
      <T x={14} y={26} a="start" s={10.5} c="var(--ink-3)">Flowing BHP ↑</T>
    </svg>
  );
}

const MAP: Record<FigureId, () => React.JSX.Element> = {
  "value-chain": ValueChain,
  "petroleum-system": PetroleumSystem,
  "trap-types": TrapTypes,
  "rig-systems": RigSystems,
  circulation: Circulation,
  "pressure-window": PressureWindow,
  "casing-program": CasingProgram,
  "bop-stack": BopStack,
  bowtie: BowTie,
  "well-profiles": WellProfiles,
  "u-tube": UTube,
  completion: Completion,
  distillation: Distillation,
  ipr: Ipr,
};

export function Figure({ id, caption }: { id: FigureId; caption: string }) {
  const F = MAP[id];
  return (
    <figure className="my-6 overflow-hidden rounded-xl border border-line bg-panel surface-3d">
      <div className="bg-[color-mix(in_oklab,var(--panel-2)_60%,var(--panel))] p-4 [&_svg]:mx-auto [&_svg]:block [&_svg]:h-auto [&_svg]:w-full [&_svg]:max-w-[640px]" role="img" aria-label={caption}>
        <F />
      </div>
      <figcaption className="border-t border-line px-4 py-2.5 text-[12.5px] text-ink-3">{caption}</figcaption>
    </figure>
  );
}
