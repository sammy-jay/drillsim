import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Briefcase,
  CloudUpload,
  GraduationCap,
  HardHat,
  Layers3,
  MonitorPlay,
  Presentation,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { WellHero } from "@/components/home/WellHero";
import { NavIcon } from "@/components/shell/NavIcon";
import { RegionalPricing, RegionalPricingFallback } from "@/components/marketing/RegionalPricing";
import { NAV, type NavItem } from "@/lib/nav";
import { PATHS, TOTALS } from "@/lib/learn/catalog";

export const metadata: Metadata = {
  title: { absolute: "DrillSim · Learn drilling engineering by doing it" },
  description:
    "Hands-on drilling engineering simulators and a structured learning center: live rig simulator, kill sheets, hydraulics, trajectory, casing design, plus guided courses, exams and certificates.",
};

const MODULES: NavItem[] = NAV.flatMap((g) => g.items);
const MODULE_COUNT = MODULES.filter((m) => !m.href.startsWith("/learn")).length;

const FEATURED = ["/simulator", "/well-control", "/hydraulics", "/trajectory", "/casing", "/reports"]
  .map((href) => MODULES.find((m) => m.href === href))
  .filter((m): m is NavItem => Boolean(m));

const AUDIENCES = [
  {
    icon: GraduationCap,
    title: "Students",
    body: "Petroleum, mechanical and chemical engineering students who want to see how the equations in class behave on a real well.",
  },
  {
    icon: Briefcase,
    title: "Graduate engineers",
    body: "New starters preparing for rotations, well-control courses and their first well programmes.",
  },
  {
    icon: HardHat,
    title: "Rig crews",
    body: "Floorhands, derrickhands and drillers moving up who want the engineering behind the job they already do.",
  },
  {
    icon: Presentation,
    title: "Trainers",
    body: "Instructors who need a live, visual way to demonstrate kicks, ECD, hole cleaning and casing loads.",
  },
];

const STEPS = [
  {
    icon: UserPlus,
    title: "Create a free account",
    body: "Sign up in under a minute. No card needed to start.",
  },
  {
    icon: MonitorPlay,
    title: "Learn, then simulate",
    body: "Work through short lessons, then try the idea on the matching simulator straight away.",
  },
  {
    icon: CloudUpload,
    title: "Progress follows you",
    body: "Lessons, quiz scores, reports and plots are saved to your account and available on any device.",
  },
];

const FAQ = [
  {
    q: "Do I need any software or a powerful computer?",
    a: "No. DrillSim runs in a modern web browser on a laptop, tablet or phone. Everything is calculated on your device, so it is fast even on a slow connection once the page has loaded.",
  },
  {
    q: "Is it suitable if I have no oil and gas background?",
    a: "Yes. The Industry Foundations path starts from how oil and gas form and explains every term the first time it appears. Each lesson has a short quiz so you know when you are ready to move on.",
  },
  {
    q: "How are payments handled?",
    a: "Visitors in Nigeria pay in naira through Paystack (cards, bank transfer and USSD). Everyone else pays in US dollars through Stripe. We never see or store your card details.",
  },
  {
    q: "Can I cancel Pro at any time?",
    a: "Yes. Cancel from the Billing page and you keep Pro until the end of the period you have already paid for. Your progress stays on your account either way.",
  },
  {
    q: "Can I use DrillSim results on a real well?",
    a: "DrillSim is an educational tool. Its models are simplified industry methods with representative data. Always verify against your company's standards and qualified engineering software before operational use.",
  },
  {
    q: "Is my progress saved if I switch devices?",
    a: "Yes. When you are signed in, lesson progress, quiz and exam scores, flashcards, saved drilling reports and well-plot data are synced to your account automatically.",
  },
];

const primary =
  "inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-[14px] font-semibold text-accent-ink transition hover:brightness-110";
const secondary =
  "inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-panel-2 px-5 text-[14px] font-medium text-ink transition hover:border-line-strong";

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
      <span className="h-px w-5 bg-accent" />
      {children}
    </div>
  );
}

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <div className="max-w-2xl">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[34px]">{title}</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{body}</p>
    </div>
  );
}

export default function Landing() {
  const hours = Math.round(TOTALS.minutes / 60);
  const stats: [string, string][] = [
    [String(MODULE_COUNT), "simulators & tools"],
    [String(TOTALS.paths), "learning paths"],
    [String(TOTALS.courses), "courses"],
    [String(TOTALS.lessons), "lessons"],
    [`${hours}+`, "hours of content"],
  ];

  return (
    <div className="overflow-x-clip">
      {/* Hero */}
      <section className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_75%_20%,var(--accent-soft),transparent_70%)]"
        />
        <div className="mx-auto grid w-full max-w-[1240px] items-center gap-10 px-4 pb-14 pt-12 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pb-20 lg:pt-16">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-accent-line bg-accent-soft px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-accent">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              Drilling engineering, hands on
            </div>
            <h1 className="text-[40px] font-semibold leading-[1.04] tracking-tight text-ink sm:text-[58px]">
              Learn to drill a well <span className="text-accent">by drilling one.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
              Guided courses that take you from the basics to well control, and the simulators to practise every idea:
              take the brake on a live rig, build a kill sheet, size casing and tune hydraulics, all in your browser.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/register" className={primary}>
                Start learning free <ArrowRight size={16} />
              </Link>
              <Link href="/pricing" className={secondary}>
                See plans
              </Link>
            </div>
            <p className="mt-4 text-[12.5px] text-ink-3">Free account · No card required · Works on any device</p>
          </div>

          <div className="relative">
            <div className="relative aspect-[4/5] max-h-[560px] w-full overflow-hidden rounded-2xl border border-line bg-panel shadow-[var(--shadow-panel)] sm:aspect-[5/5]">
              <div className="absolute inset-0 p-4 sm:p-6">
                <WellHero />
              </div>
            </div>
            <div className="absolute -left-3 top-8 hidden rounded-xl border border-line bg-panel/95 px-4 py-3 shadow-lg backdrop-blur sm:block">
              <div className="text-[11px] font-medium uppercase tracking-wide text-ink-3">Kill mud weight</div>
              <div className="num mt-0.5 text-[20px] font-semibold text-ink">
                11.4 <span className="text-[12px] font-medium text-ink-3">ppg</span>
              </div>
            </div>
            <div className="absolute -right-3 bottom-10 hidden rounded-xl border border-line bg-panel/95 px-4 py-3 shadow-lg backdrop-blur sm:block">
              <div className="text-[11px] font-medium uppercase tracking-wide text-ink-3">ECD at bit</div>
              <div className="num mt-0.5 text-[20px] font-semibold text-ink">
                10.82 <span className="text-[12px] font-medium text-ink-3">ppg</span>
              </div>
            </div>
          </div>
        </div>

        <div className="border-y border-line bg-panel/60">
          <dl className="mx-auto grid w-full max-w-[1240px] grid-cols-2 gap-6 px-4 py-7 sm:grid-cols-5 sm:px-8">
            {stats.map(([v, k]) => (
              <div key={k}>
                <dt className="sr-only">{k}</dt>
                <dd className="num text-[28px] font-semibold leading-none text-ink">{v}</dd>
                <dd className="mt-1.5 text-[12.5px] text-ink-3">{k}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto w-full max-w-[1240px] scroll-mt-20 px-4 py-20 sm:px-8">
        <SectionHead
          eyebrow="Simulators & tools"
          title="The whole well, from plan to TD"
          body={`${MODULE_COUNT} interactive modules built on standard oilfield methods and units. Change an input and watch pressures, loads and limits respond instantly.`}
        />
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED.map((m) => (
            <div key={m.href} className="flex flex-col rounded-xl border border-line bg-panel p-5">
              <span className="grid size-10 place-items-center rounded-lg border border-line bg-panel-2 text-accent">
                <NavIcon name={m.icon} size={19} strokeWidth={1.8} />
              </span>
              <h3 className="mt-4 text-[16px] font-semibold tracking-tight text-ink">{m.title}</h3>
              <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-ink-2">{m.description}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {m.tags.map((t) => (
                  <span key={t} className="rounded-md bg-panel-2 px-2 py-0.5 text-[11.5px] font-medium text-ink-3 ring-1 ring-inset ring-line">
                    {t}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {MODULES.filter((m) => !m.href.startsWith("/learn") && !FEATURED.includes(m)).map((m) => (
            <span key={m.href} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1 text-[12.5px] text-ink-2">
              <NavIcon name={m.icon} size={13} strokeWidth={1.8} className="text-ink-3" />
              {m.short}
            </span>
          ))}
        </div>
      </section>

      {/* Learning */}
      <section id="learning" className="scroll-mt-20 border-y border-line bg-panel/50">
        <div className="mx-auto w-full max-w-[1240px] px-4 py-20 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHead
              eyebrow="Learning Center"
              title="A structured path from beginner to well-control ready"
              body={`${TOTALS.courses} courses and ${TOTALS.lessons} lessons written for people starting out. Every lesson ends with a quiz, every course with an exam, and every path with a certificate.`}
            />
            <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13.5px] text-ink-2">
              {[
                { Icon: BookOpenCheck, label: `${TOTALS.questions} quiz questions` },
                { Icon: ShieldCheck, label: "Course exams" },
                { Icon: Layers3, label: "Spaced-repetition flashcards" },
                { Icon: GraduationCap, label: "Path certificates" },
              ].map(({ Icon, label }) => (
                <li key={label} className="flex items-center gap-2">
                  <Icon size={15} className="text-accent" /> {label}
                </li>
              ))}
            </ul>
          </div>
          <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PATHS.map((p, i) => (
              <li key={p.id} className="flex flex-col rounded-xl border border-line bg-panel p-5">
                <div className="flex items-center justify-between">
                  <span className="num grid size-7 place-items-center rounded-md bg-panel-3 text-[12px] font-semibold text-ink-2">{i + 1}</span>
                  <span className="text-[11.5px] text-ink-3">
                    {p.courses.length} {p.courses.length === 1 ? "course" : "courses"}
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold leading-snug text-ink">{p.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{p.tagline}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Audiences */}
      <section className="mx-auto w-full max-w-[1240px] px-4 py-20 sm:px-8">
        <SectionHead
          eyebrow="Who it's for"
          title="Built for the classroom and the drill floor"
          body="Plain-language lessons for newcomers and enough engineering depth for working professionals."
        />
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-line bg-panel p-5">
              <Icon size={20} className="text-accent" strokeWidth={1.8} />
              <h3 className="mt-3 text-[15px] font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <div key={title} className="relative rounded-xl border border-dashed border-line-strong p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-accent text-accent-ink">
                  <Icon size={17} />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">Step {i + 1}</span>
              </div>
              <h3 className="mt-3 text-[15px] font-semibold text-ink">{title}</h3>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-20 border-y border-line bg-panel/50">
        <div className="mx-auto w-full max-w-[1240px] px-4 py-20 sm:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">Pricing</div>
            <h2 className="text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[34px]">Start free. Go Pro when you&apos;re ready.</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
              Prices are shown in your local billing currency: naira through Paystack in Nigeria, US dollars through
              Stripe everywhere else.
            </p>
          </div>
          <Suspense fallback={<RegionalPricingFallback />}>
            <RegionalPricing />
          </Suspense>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto w-full max-w-[880px] scroll-mt-20 px-4 py-20 sm:px-8">
        <div className="text-center">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">FAQ</div>
          <h2 className="text-[28px] font-semibold tracking-tight text-ink sm:text-[34px]">Questions, answered</h2>
        </div>
        <div className="mt-10 divide-y divide-line rounded-xl border border-line bg-panel">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[14.5px] font-medium text-ink">
                {f.q}
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-panel-2 text-ink-3 transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto w-full max-w-[1240px] px-4 pb-20 sm:px-8">
        <div className="relative overflow-hidden rounded-2xl border border-accent-line bg-accent-soft px-6 py-12 text-center sm:px-12">
          <h2 className="text-[26px] font-semibold tracking-tight text-ink sm:text-[32px]">Your first lesson takes ten minutes.</h2>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-ink-2">
            Create a free account and pick up exactly where you left off, on any device.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/register" className={primary}>
              Create free account <ArrowRight size={16} />
            </Link>
            <Link href="/login" className={secondary}>
              I already have an account
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
