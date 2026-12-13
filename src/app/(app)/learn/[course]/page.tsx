import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CourseView } from "@/components/learn/CourseView";
import { LearnSkeleton } from "@/components/learn/Skeleton";
import { PageContainer } from "@/components/ui/Panel";
import { COURSES, getCourse } from "@/lib/learn/catalog";

export function generateStaticParams() {
  return COURSES.map((c) => ({ course: c.id }));
}

export async function generateMetadata({ params }: PageProps<"/learn/[course]">): Promise<Metadata> {
  const { course } = await params;
  const c = getCourse(course);
  return c ? { title: c.title, description: c.summary } : { title: "Course not found" };
}

async function Course({ params }: { params: PageProps<"/learn/[course]">["params"] }) {
  const { course } = await params;
  if (!getCourse(course)) notFound();
  return <CourseView courseId={course} />;
}

export default function Page({ params }: PageProps<"/learn/[course]">) {
  return (
    <PageContainer wide>
      <Suspense fallback={<LearnSkeleton />}>
        <Course params={params} />
      </Suspense>
    </PageContainer>
  );
}
