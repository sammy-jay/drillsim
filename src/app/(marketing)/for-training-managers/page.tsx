import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, ClipboardList, FileDown, GraduationCap, HardHat, Users } from "lucide-react";
import { Logo } from "@/components/shell/Logo";
import { PrintButton } from "@/components/ui/PrintButton";
import { TOTALS } from "@/lib/learn/catalog";
import { TEAM_BANDS, TEAM_MIN_SEATS, formatPrice } from "@/lib/billing/plans";
import { COMPANY } from "@/lib/site/company";
import { siteUrl } from "@/lib/site/url";

export const metadata: Metadata = {
  title: "For training managers",
  description:
    "DrillSim for drilling contractors, operators and universities: structured courses, scored 3D rig drills, an instructor view, exportable training records and certificates anyone can check.",
};

/*
 * A one-page overview for training managers and HSE leads. It prints on one A4 or Letter page
 * ("Save as PDF"), so it doubles as the leaflet to attach to emails.
 */

const site = siteUrl()?.host ?? "";

const TRAINEES = [
  `${TOTALS.courses} courses and ${TOTALS.lessons} lessons in ${TOTALS.paths} paths, from the oil and gas value chain to well control, completions and HSE`,
  `${TOTALS.questions}+ quiz questions with explanations, and a final exam for every course`,
  "A scored kick drill on a 3D rig floor: spot the kick, space out, shut in, read the pressures, work out kill mud",
  "A timed hazard hunt and a first-person rig walk-round for site induction",
  "Engineering tools for hydraulics, kill sheets, casing, torque and drag, trajectory and cementing",
];

const MANAGERS = [
  { icon: Users, text: "A company workspace: invite trainees by link, see who has started and who is stuck" },
  { icon: ClipboardList, text: "Instructor view with every trainee's attempts, best scores and the points they lost" },
  { icon: FileDown, text: "Training records as PDF and CSV, by date range, for audits and HSE files" },
  { icon: BadgeCheck, text: "Certificates of completion with an ID anyone can check online" },
];

const STEPS = [
  ["Pilot", "Start with a small group for a few weeks and look at the results together."],
  ["Roll out", "Buy seats for the team; one yearly invoice, bank transfer or purchase order."],
  ["Review", "Export the records each quarter; move seats to new starters as people leave."],
];

export default function TrainingManagersPage() {
  return (
    <div className="print-sheet mx-auto w-full max-w-[900px] px-4 py-12 sm:px-8 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-[13px] text-ink-3">One page for your training plan. Print it or save it as a PDF to share.</p>
        <PrintButton />
      </div>

      <article className="surface-3d rounded-2xl border border-line p-7 sm:p-9 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-5">
          <div>
            <Logo />
            <h1 className="mt-4 text-[26px] font-semibold leading-tight tracking-tight text-ink sm:text-[30px] print:text-[24px]">
              Drilling training your crews will actually practise
            </h1>
            <p className="mt-2 max-w-[60ch] text-[14px] leading-relaxed text-ink-2 print:text-[12.5px]">
              Structured courses, scored drills on a 3D rig and real engineering tools in the browser, with the records a
              training manager needs. For drilling contractors, operators, service companies and universities.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-7 sm:grid-cols-2 print:mt-4 print:grid-cols-2 print:gap-5">
          <section>
            <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-accent">
              <GraduationCap size={16} /> What trainees get
            </h2>
            <ul className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-ink-2 print:text-[11.5px]">
              {TRAINEES.map((t) => (
                <li key={t} className="flex gap-2">
                  <span aria-hidden className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-accent" />
                  {t}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.12em] text-accent">
              <HardHat size={16} /> What you get
            </h2>
            <ul className="mt-3 space-y-2.5 text-[13.5px] leading-relaxed text-ink-2 print:text-[11.5px]">
              {MANAGERS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-2.5">
                  <Icon size={16} className="mt-0.5 shrink-0 text-ink-3" />
                  {text}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="mt-7 print:mt-5">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-accent">Team pricing, per seat per year</h2>
          <div className="mt-3 overflow-hidden rounded-xl border border-line">
            <table className="w-full text-left text-[13.5px] print:text-[11.5px]">
              <thead className="bg-panel-2 text-[12px] text-ink-3">
                <tr>
                  <th className="px-4 py-2 font-medium">Team size</th>
                  <th className="px-4 py-2 font-medium">US dollars</th>
                  <th className="px-4 py-2 font-medium">Nigerian naira</th>
                </tr>
              </thead>
              <tbody>
                {TEAM_BANDS.map((b) => (
                  <tr key={b.from} className="border-t border-line">
                    <td className="px-4 py-2 text-ink">{b.to ? `${b.from}–${b.to} seats` : `${b.from}+ seats`}</td>
                    <td className="px-4 py-2 tabular-nums text-ink-2">{formatPrice(b.perSeat.USD, "USD")}</td>
                    <td className="px-4 py-2 tabular-nums text-ink-2">{formatPrice(b.perSeat.NGN, "NGN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12px] text-ink-3">
            From {TEAM_MIN_SEATS} seats. List prices before VAT or sales tax. Every seat includes all courses, exams, certificates and drills.
          </p>
        </section>

        <section className="mt-7 grid gap-3 sm:grid-cols-3 print:mt-5 print:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <div key={title} className="rounded-xl border border-line p-4 print:p-3">
              <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-3">Step {i + 1}</div>
              <div className="mt-1 text-[14.5px] font-semibold text-ink print:text-[12.5px]">{title}</div>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-2 print:text-[11px]">{body}</p>
            </div>
          ))}
        </section>

        <div className="mt-7 flex flex-wrap items-end justify-between gap-4 border-t border-line pt-5 print:mt-5 print:pt-3">
          <div className="text-[13.5px] text-ink-2 print:text-[12px]">
            <div className="font-semibold text-ink">Talk to us about a pilot</div>
            <div className="mt-0.5">
              {site ? `${site}/contact` : "Use the contact page on our website"}
              {COMPANY.email ? ` · ${COMPANY.email}` : ""}
            </div>
          </div>
          <Link href="/contact?topic=team" className="btn-3d inline-flex h-10 items-center rounded-lg px-4 text-[13.5px] font-semibold print:hidden">
            Get a team quote
          </Link>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-ink-3 print:text-[9.5px]">
          DrillSim is for preparation and refresher practice. It complements accredited well-control certification and does not
          replace it. Models are simplified industry methods with representative data.
        </p>
      </article>
    </div>
  );
}
