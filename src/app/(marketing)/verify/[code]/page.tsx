import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, CircleX } from "lucide-react";
import { LogoMark } from "@/components/shell/Logo";
import { VerifyLookup } from "@/components/marketing/VerifyLookup";
import { findCertificate, normalizeCode } from "@/lib/learn/certificates";
import { isDatabaseConfigured } from "@/lib/mongodb";

/** One page per certificate ID, looked up per request. */
export const instant = false;

export const metadata: Metadata = { title: "Certificate check", robots: { index: false } };

const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

async function Result({ params }: { params: PageProps<"/verify/[code]">["params"] }) {
  const raw = decodeURIComponent((await params).code);
  const cert = isDatabaseConfigured() ? await findCertificate(raw).catch(() => null) : null;
  if (!cert) {
    return (
      <div>
        <div className="flex items-center gap-3">
          <CircleX size={30} className="text-critical" />
          <h1 className="text-[28px] font-semibold tracking-tight text-ink">No certificate found</h1>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
          There is no DrillSim certificate with the ID <span className="num font-medium text-ink">{normalizeCode(raw) ?? raw.slice(0, 40)}</span>. Check
          it was typed exactly as printed. A certificate is also removed if its holder deletes their account.
        </p>
        <div className="mt-8">
          <VerifyLookup initial={raw.slice(0, 40)} />
        </div>
      </div>
    );
  }
  if (cert.revokedAt) {
    return (
      <div>
        <div className="flex items-center gap-3">
          <CircleX size={30} className="text-critical" />
          <h1 className="text-[28px] font-semibold tracking-tight text-ink">Certificate withdrawn</h1>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
          DrillSim issued the certificate <span className="num font-medium text-ink">{cert.code}</span> for {cert.pathTitle}, and withdrew
          it on {fmt(cert.revokedAt)}. It is no longer valid.
        </p>
        <div className="mt-8">
          <VerifyLookup />
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="inline-flex items-center gap-2 rounded-full bg-good/10 px-3 py-1 text-[12.5px] font-semibold text-good-ink ring-1 ring-inset ring-good/30">
        <BadgeCheck size={15} /> Genuine DrillSim certificate
      </div>
      <div className="surface-3d mt-6 rounded-2xl border border-line p-7">
        <div className="flex items-center gap-3">
          <LogoMark size={34} />
          <div className="text-[11.5px] font-semibold uppercase tracking-[0.2em] text-ink-3">Certificate of completion</div>
        </div>
        <dl className="mt-6 grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-[12px] text-ink-3">Issued to</dt>
            <dd className="mt-0.5 text-[20px] font-semibold text-ink">{cert.name}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-3">Learning path</dt>
            <dd className="mt-0.5 text-[17px] font-semibold text-ink">{cert.pathTitle}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-3">Completed</dt>
            <dd className="mt-0.5 text-[15px] text-ink">{fmt(cert.completedAt)}</dd>
          </div>
          <div>
            <dt className="text-[12px] text-ink-3">Certificate ID</dt>
            <dd className="num mt-0.5 text-[15px] text-ink">{cert.code}</dd>
          </div>
        </dl>
        <div className="mt-6 border-t border-line pt-4">
          <div className="text-[12px] text-ink-3">Courses in this path, each passed with an exam score of 80 % or more</div>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {cert.courses.map((c) => (
              <li key={c} className="rounded-md bg-panel-2 px-2 py-0.5 text-[12.5px] text-ink-2 ring-1 ring-inset ring-line">
                {c}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-5 text-[12.5px] leading-relaxed text-ink-3">
        This shows the holder completed DrillSim&apos;s online courses and exams for this path. It is preparation and refresher
        training, not an accredited well-control or drilling qualification.{" "}
        <Link href="/terms" className="underline hover:text-ink">
          Terms
        </Link>
      </p>
    </div>
  );
}

export default function CertificateCheckPage({ params }: PageProps<"/verify/[code]">) {
  return (
    <div className="mx-auto w-full max-w-[680px] px-4 py-20 sm:px-8">
      <Suspense fallback={<div className="h-72 animate-pulse rounded-2xl bg-panel-2" />}>
        <Result params={params} />
      </Suspense>
    </div>
  );
}
