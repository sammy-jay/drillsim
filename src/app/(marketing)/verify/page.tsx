import type { Metadata } from "next";
import { BadgeCheck } from "lucide-react";
import { VerifyLookup } from "@/components/marketing/VerifyLookup";

export const metadata: Metadata = {
  title: "Check a certificate",
  description: "Confirm that a DrillSim certificate of completion is genuine.",
};

export default function VerifyPage() {
  return (
    <div className="mx-auto w-full max-w-[640px] px-4 py-20 sm:px-8">
      <BadgeCheck size={34} className="text-accent" />
      <h1 className="mt-4 text-[34px] font-semibold leading-tight tracking-tight text-ink">Check a certificate</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
        Every DrillSim certificate of completion has an ID like <span className="num font-medium text-ink">DS-7K2M-QX9D-4HPT</span>. Enter it to see who
        it was issued to, for which learning path and when.
      </p>
      <div className="mt-8">
        <VerifyLookup />
      </div>
    </div>
  );
}
