"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Award, BadgeCheck, Check, Lock, Printer, UserRound } from "lucide-react";
import { Button } from "@/components/ui/fields";
import { cn } from "@/components/ui/Panel";
import { LogoMark } from "@/components/shell/Logo";
import { PATHS } from "@/lib/learn/catalog";
import { examPassed, pathProgress, useLearn } from "@/lib/learn/progress";
import { LEARN_KEY } from "@/lib/learn/state";
import { Crumbs } from "./CourseView";
import { Bar, PathIcon } from "./ui";

type Issued = { code: string; name: string; pathId: string; completedAt: string; revokedAt: string | null };
type Server = { status: "loading" } | { status: "error"; message: string } | { status: "ok"; name: string; verifyBase: string; certs: Issued[] };

/**
 * Saves the exam results to the account, then asks the server to issue a certificate for every
 * completed path. The server checks the saved results and uses the account name, so anyone can
 * verify the certificate's ID.
 */
function useIssued(complete: string) {
  const { state } = useLearn();
  const [server, setServer] = useState<Server>({ status: "loading" });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        await fetch("/api/user-data", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: { [LEARN_KEY]: state } }) });
        const res = await fetch("/api/certificates", { method: "POST" });
        const json = (await res.json()) as { name?: string; verifyBase?: string; certificates?: Issued[]; error?: string };
        if (!live) return;
        if (!res.ok || !json.certificates) setServer({ status: "error", message: json.error ?? "Certificates couldn't be loaded. Check your connection and refresh." });
        else setServer({ status: "ok", name: json.name ?? "", verifyBase: json.verifyBase ?? "", certs: json.certificates });
      } catch {
        if (live) setServer({ status: "error", message: "Certificates couldn't be loaded. Check your connection and refresh." });
      }
    })();
    return () => {
      live = false;
    };
    // Re-issue only when the set of completed paths changes, not on every progress tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);
  return server;
}

export function Certificates() {
  const { state } = useLearn();
  const [printing, setPrinting] = useState<string | null>(null);
  const complete = PATHS.filter((p) => pathProgress(state, p.id).complete).map((p) => p.id).join(",");
  const server = useIssued(complete);
  const name = server.status === "ok" ? server.name : "";

  return (
    <div>
      <div className="print:hidden">
        <Crumbs items={[{ href: "/learn", label: "Learning Center" }, { label: "Certificates" }]} />
        <h1 className="text-[30px] font-semibold tracking-tight text-ink">Certificates</h1>
        <p className="mt-1 max-w-2xl text-[14.5px] text-ink-2">
          Pass every course exam in a learning path (80 % or higher) to earn its certificate of completion. Each certificate has an
          ID that employers can check on the DrillSim website.
        </p>
        <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-2">
          <UserRound size={14} className="text-ink-3" />
          Issued to the name on your account{name ? <>: <span className="font-medium text-ink">{name}</span></> : ""}.
          <Link href="/account" className="text-accent hover:underline">
            Change it
          </Link>
        </p>
        {server.status === "error" && (
          <p className="mt-3 rounded-lg bg-warning/10 px-3 py-2 text-[13px] text-ink ring-1 ring-inset ring-warning/30">{server.message}</p>
        )}
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2 print:block">
        {PATHS.map((p) => {
          const pp = pathProgress(state, p.id);
          const dates = p.courses.map((c) => state.exams[c.id]?.at ?? "").filter(Boolean).sort();
          const date = dates[dates.length - 1] ?? "";
          const cert = server.status === "ok" ? server.certs.find((c) => c.pathId === p.id) : undefined;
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
                    {cert?.name || name || "…"}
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
                      <div className="text-[13px] font-semibold text-ink">{cert?.completedAt || date || "—"}</div>
                      Date
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold text-ink">{cert?.code ?? (server.status === "loading" ? "Issuing…" : "—")}</div>
                      Certificate ID
                    </div>
                  </div>
                  {cert?.revokedAt && (
                    <div className="mt-4 text-[12px] font-medium text-critical">
                      This certificate has been withdrawn. Contact us if you think this is a mistake.
                    </div>
                  )}
                  {cert && !cert.revokedAt && server.status === "ok" && (
                    <div className="mt-4 flex items-center justify-center gap-1.5 text-[11.5px] text-ink-3">
                      <BadgeCheck size={13} className="text-accent" />
                      Check this certificate at {server.verifyBase.replace(/^https?:\/\//, "")}/{cert.code}
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-2 flex justify-end print:hidden">
                {cert && (
                  <Link href={`/verify/${cert.code}`} target="_blank" className="mr-auto inline-flex items-center gap-1 text-[12.5px] text-accent hover:underline">
                    <BadgeCheck size={13} /> Open the check page
                  </Link>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!cert || Boolean(cert.revokedAt)}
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
