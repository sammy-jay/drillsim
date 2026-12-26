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
import { LandingHero } from "@/components/marketing/LandingHero";
import { RigScene } from "@/components/three/RigScene";
import { Tilt } from "@/components/ui/Tilt";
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

const primary = "btn-3d inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-semibold";
const secondary = "btn-glass inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-medium";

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
      <LandingHero />

      {/* Stats */}
      <section className="relative z-10 mx-auto mt-4 w-full max-w-[1240px] px-4 sm:px-8 md:-mt-10">
        <dl className="surface-3d grid grid-cols-2 gap-6 rounded-2xl border border-line px-6 py-7 sm:grid-cols-5 sm:px-8">
          {stats.map(([v, k]) => (
            <div key={k}>
              <dt className="sr-only">{k}</dt>
              <dd className="num bg-gradient-to-b from-ink to-ink-3 bg-clip-text text-[30px] font-semibold leading-none text-transparent">{v}</dd>
              <dd className="mt-1.5 text-[12.5px] text-ink-3">{k}</dd>
            </div>
          ))}
        </dl>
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
            <Tilt key={m.href} className="surface-3d flex flex-col rounded-2xl border border-line p-6">
              <span className="icon-3d pop size-12">
                <NavIcon name={m.icon} size={21} strokeWidth={1.8} />
              </span>
              <h3 className="pop-sm mt-5 text-[16.5px] font-semibold tracking-tight text-ink">{m.title}</h3>
              <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-ink-2">{m.description}</p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {m.tags.map((t) => (
                  <span key={t} className="rounded-md bg-panel-2 px-2 py-0.5 text-[11.5px] font-medium text-ink-3 ring-1 ring-inset ring-line">
                    {t}
                  </span>
                ))}
              </div>
            </Tilt>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {MODULES.filter((m) => !m.href.startsWith("/learn") && !FEATURED.includes(m)).map((m) => (
            <span key={m.href} className="surface-3d inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[12.5px] text-ink-2">
              <NavIcon name={m.icon} size={13} strokeWidth={1.8} className="text-ink-3" />
              {m.short}
            </span>
          ))}
        </div>
      </section>

      {/* Field Life */}
      <section id="field-life" className="relative scroll-mt-20 overflow-hidden border-y border-line">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_80%_40%,var(--glow-2),transparent_70%),radial-gradient(40%_50%_at_10%_80%,var(--glow-1),transparent_70%)]" />
        <div className="relative mx-auto grid w-full max-w-[1240px] items-center gap-12 px-4 py-24 sm:px-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <SectionHead
              eyebrow="Field Life"
              title="Run a whole field, from the first shot to first oil"
              body="Shoot seismic, pick the well, rig up on land, on a jack-up or a semi-sub in deep water, and drill a multi-well pad. Fight kicks, losses, twist-offs and junk in the hole, fish and mill your way out, then complete and produce."
            />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                ["Live driller's console", "Weight, torque, pressure and pit gauges that react to every move."],
                ["Fishing & milling", "Overshots, washover, magnets, junk baskets and sidetracks."],
                ["Multi-well pads", "Skid the rig and drill several wells from one cellar."],
                ["Production & economics", "Choke, ESP, water cut, offloads and payback."],
              ].map(([t, b]) => (
                <li key={t} className="surface-3d rounded-xl border border-line p-4">
                  <div className="text-[14px] font-semibold text-ink">{t}</div>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{b}</p>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/demo" className={primary}>
                Play the onshore demo <ArrowRight size={16} />
              </Link>
              <Link href="/register" className={secondary}>
                Start a full campaign
              </Link>
            </div>
            <p className="mt-3 text-[12.5px] text-ink-3">The demo runs in your browser with no account. Sign up to unlock offshore campaigns and keep your projects.</p>
          </div>
          <div className="relative [perspective:1600px]">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-line shadow-[var(--shadow-3d-lift)] transition-transform duration-700 lg:[transform:rotateY(-9deg)_rotateX(3deg)] lg:hover:[transform:rotateY(-3deg)_rotateX(1deg)]">
              <RigScene env="deep" night={{ dark: 0.92, light: 0.35 }} className="absolute inset-0" />
              <div className="pointer-events-none absolute inset-0 rounded-3xl ring-1 ring-inset ring-white/10" />
              <div className="glass absolute left-4 top-4 rounded-xl px-3.5 py-2.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-ink-3">Deepwater · semi-sub</div>
                <div className="mt-0.5 text-[13px] font-medium text-ink">4,500 ft of water</div>
              </div>
              <div className="glass absolute bottom-4 right-4 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium text-ink">
                <span className="size-2 animate-pulse rounded-full bg-good" /> Drilling ahead · 12-1/4&quot; hole
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Learning */}
      <section id="learning" className="scroll-mt-20 border-b border-line bg-panel/40">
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
              <Tilt as="li" key={p.id} className="surface-3d flex flex-col rounded-2xl border border-line p-5">
                <div className="flex items-center justify-between">
                  <span className="icon-3d pop num size-9 text-[13px] font-semibold">{i + 1}</span>
                  <span className="text-[11.5px] text-ink-3">
                    {p.courses.length} {p.courses.length === 1 ? "course" : "courses"}
                  </span>
                </div>
                <h3 className="mt-3 text-[15px] font-semibold leading-snug text-ink">{p.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{p.tagline}</p>
              </Tilt>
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
            <Tilt key={title} className="surface-3d rounded-2xl border border-line p-5">
              <span className="icon-3d pop size-10">
                <Icon size={19} strokeWidth={1.8} />
              </span>
              <h3 className="mt-4 text-[15px] font-semibold text-ink">{title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{body}</p>
            </Tilt>
          ))}
        </div>

        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <div key={title} className="relative rounded-xl border border-dashed border-line-strong p-5">
              <div className="flex items-center gap-3">
                <span className="btn-3d grid size-9 place-items-center rounded-full">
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
      <section id="pricing" className="scroll-mt-20 border-y border-line bg-panel/40">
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
        <div className="surface-3d mt-10 divide-y divide-line rounded-2xl border border-line">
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
        <div className="relative overflow-hidden rounded-3xl border border-accent-line bg-accent-soft px-6 py-14 text-center shadow-[var(--shadow-3d-lift)] sm:px-12">
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl opacity-70">
            <div className="grid-floor" />
          </div>
          <h2 className="relative text-[26px] font-semibold tracking-tight text-ink sm:text-[32px]">Your first lesson takes ten minutes.</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-[15px] text-ink-2">
            Create a free account and pick up exactly where you left off, on any device.
          </p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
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
