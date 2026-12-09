import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LessonView } from "@/components/learn/LessonView";
import { LearnSkeleton } from "@/components/learn/Skeleton";
import { PageContainer } from "@/components/ui/Panel";
import { COURSES, getLesson } from "@/lib/learn/catalog";

export function generateStaticParams() {
  return COURSES.flatMap((c) => c.lessons.map((l) => ({ course: c.id, lesson: l.slug })));
}

export async function generateMetadata({ params }: PageProps<"/learn/[course]/[lesson]">): Promise<Metadata> {
  const { course, lesson } = await params;
  const found = getLesson(course, lesson);
  return found ? { title: `${found.lesson.title} · ${found.course.title}`, description: found.lesson.summary } : { title: "Lesson not found" };
}

async function Lesson({ params }: { params: PageProps<"/learn/[course]/[lesson]">["params"] }) {
  const { course, lesson } = await params;
  if (!getLesson(course, lesson)) notFound();
  return <LessonView courseId={course} slug={lesson} />;
}

export default function Page({ params }: PageProps<"/learn/[course]/[lesson]">) {
  return (
    <PageContainer wide>
      <Suspense fallback={<LearnSkeleton />}>
        <Lesson params={params} />
      </Suspense>
    </PageContainer>
  );
}
