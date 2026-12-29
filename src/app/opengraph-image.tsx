import { ImageResponse } from "next/og";
import { TOTALS } from "@/lib/learn/catalog";

export const alt = "DrillSim: learn drilling engineering by doing it";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const ACCENT = "#ff7a33";

/** Social preview for every page: brand, the pitch and the size of the curriculum. */
export default function OpengraphImage() {
  const stats: [string, string][] = [
    [String(TOTALS.paths), "learning paths"],
    [String(TOTALS.courses), "courses"],
    [String(TOTALS.lessons), "lessons"],
    [String(TOTALS.questions), "quiz questions"],
  ];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "radial-gradient(ellipse at 85% 20%, #3a1a08 0%, #0b0c0e 60%)",
          color: "#f2f2ef",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect x="1" y="1" width="30" height="30" rx="8" fill={ACCENT} />
            <path
              d="M16 5 L10.5 22 M16 5 L21.5 22 M12.2 16.5 H19.8 M13.6 12 H18.4 M11.3 19.5 L20.7 19.5 M16 5 V24"
              stroke="#160a03"
              strokeWidth="1.7"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M13.8 24 H18.2 L16 27.5 Z" fill="#160a03" />
          </svg>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 34 }}>DrillSim</div>
            <div style={{ fontSize: 16, letterSpacing: 3, color: "#9a9a94", textTransform: "uppercase" }}>Engineering Suite</div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 76, lineHeight: 1.05 }}>
            {/* Words laid out with a fixed gap: the renderer's kerning widens some spaces. */}
            {[["Learn to drill a well", "#f2f2ef"], ["by drilling one.", ACCENT]].map(([line, color]) => (
              <div key={line} style={{ display: "flex", gap: 19, color }}>
                {line.split(" ").map((w, i) => (
                  <span key={i}>{w}</span>
                ))}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 22, fontSize: 28, color: "#c9c9c3", lineHeight: 1.35, maxWidth: 940 }}>
            Guided courses, a live 3D rig, scored kick drills and hazard hunts, and the engineering tools to plan a well.
          </div>
        </div>

        <div style={{ display: "flex", gap: 48 }}>
          {stats.map(([v, k]) => (
            <div key={k} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 44 }}>{v}</div>
              <div style={{ fontSize: 20, color: "#9a9a94" }}>{k}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
