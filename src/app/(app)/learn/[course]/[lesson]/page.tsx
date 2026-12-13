import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { LessonView } from "@/components/learn/LessonView";
import { LearnSkeleton } from "@/components/learn/Skeleton";
import { PageContainer } from "@/components/ui/Panel";
import { COURSES, getLesson } from "@/lib/learn/catalog";
import { Paywall } from "@/components/account/Paywall";
import { getCurrentUser } from "@/lib/auth/dal";
import { requiresPro } from "@/lib/billing/paywall";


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
  const found = getLesson(course, lesson);
  if (!found) notFound();
  if (requiresPro("lesson", found.course.level) && (await getCurrentUser())?.plan !== "pro") {
    return (
      <Paywall
        title={`${found.course.level} lessons are part of Pro`}
        body={`“${found.lesson.title}” is in ${found.course.title}, a ${found.course.level.toLowerCase()} course. Upgrade to unlock every course, exam and certificate.`}
        backHref={`/learn/${found.course.id}`}
        backLabel="Back to course"
      />
    );
  }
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
