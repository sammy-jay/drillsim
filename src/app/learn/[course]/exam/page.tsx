import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ExamView } from "@/components/learn/ExamView";
import { LearnSkeleton } from "@/components/learn/Skeleton";
import { PageContainer } from "@/components/ui/Panel";
import { COURSES, getCourse } from "@/lib/learn/catalog";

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
  if (!getCourse(course)) notFound();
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
