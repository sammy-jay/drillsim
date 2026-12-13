import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ExamView } from "@/components/learn/ExamView";
import { LearnSkeleton } from "@/components/learn/Skeleton";
import { PageContainer } from "@/components/ui/Panel";
import { COURSES, getCourse } from "@/lib/learn/catalog";
import { Paywall } from "@/components/account/Paywall";
import { getCurrentUser } from "@/lib/auth/dal";
import { requiresPro } from "@/lib/billing/paywall";


export function generateStaticParams() {
  return COURSES.map((c) => ({ course: c.id }));
}

export async function generateMetadata({ params }: PageProps<"/learn/[course]/exam">): Promise<Metadata> {
  const { course } = await params;
  const c = getCourse(course);
  return { title: c ? `Exam · ${c.title}` : "Exam" };
}

async function Exam({ params }: { params: PageProps<"/learn/[course]/exam">["params"] }) {
  const { course } = await params;
  const c = getCourse(course);
  if (!c) notFound();
  if (requiresPro("exam") && (await getCurrentUser())?.plan !== "pro") {
    return (
      <Paywall
        title="Course exams are part of Pro"
        body={`The ${c.title} exam draws from the full question bank and counts towards your path certificate.`}
        backHref={`/learn/${c.id}`}
        backLabel="Back to course"
      />
    );
  }
  return <ExamView courseId={course} />;
}

export default function Page({ params }: PageProps<"/learn/[course]/exam">) {
  return (
    <PageContainer>
      <Suspense fallback={<LearnSkeleton />}>
        <Exam params={params} />
      </Suspense>
    </PageContainer>
  );
}
