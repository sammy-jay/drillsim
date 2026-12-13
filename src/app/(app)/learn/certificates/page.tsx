import type { Metadata } from "next";
import { Suspense } from "react";
import { Certificates } from "@/components/learn/Certificates";
import { LearnSkeleton } from "@/components/learn/Skeleton";
import { Paywall } from "@/components/account/Paywall";
import { PageContainer } from "@/components/ui/Panel";
import { getCurrentUser } from "@/lib/auth/dal";
import { requiresPro } from "@/lib/billing/paywall";

export const metadata: Metadata = { title: "Certificates" };

async function GatedCertificates() {
  if ((await getCurrentUser())?.plan !== "pro") {
    return (
      <Paywall
        title="Certificates are part of Pro"
        body="Finish every course exam in a learning path to earn a printable certificate with your name on it."
        backHref="/learn"
        backLabel="Back to Learning Center"
      />
    );
  }
  return <Certificates />;
}

export default function Page() {
  return (
    <PageContainer wide>
      {requiresPro("certificates") ? (
        <Suspense fallback={<LearnSkeleton />}>
          <GatedCertificates />
        </Suspense>
      ) : (
        <Certificates />
      )}
    </PageContainer>
  );
}
