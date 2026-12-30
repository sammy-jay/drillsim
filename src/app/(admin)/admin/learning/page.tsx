import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Panel } from "@/components/ui/Panel";
import { DataTable, Stat, StatGrid } from "@/components/ui/Stat";
import { AdminLoading } from "@/components/admin/Loading";
import { AdminTitle, num, pct } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { learningStats } from "@/lib/admin/data";
import { EXAM_PASS } from "@/lib/learn/catalog";

export const instant = false;

export const metadata: Metadata = { title: "Learning" };

async function Learning() {
  await requireAdmin("/admin/learning");
  const s = await learningStats();
  const rate = (a: number, b: number) => (b ? a / b : null);
  return (
    <>
      <AdminTitle
        title="Learning"
        description={`How far learners get through each course. Exams pass at ${EXAM_PASS}%. Course content itself lives in the codebase (src/lib/learn/content), so changes ship with a deploy.`}
      />
      <div className="space-y-5">
        <StatGrid>
          <Stat label="Accounts with saved progress" value={num(s.learners)} emphasis />
          <Stat label="Have started a course" value={num(s.active)} />
          <Stat label="Lessons completed" value={num(s.lessons)} />
          <Stat label="Certificates issued" value={num(s.paths.reduce((a, p) => a + p.certificates, 0))} />
        </StatGrid>

        <Panel title="Courses" subtitle="Started = at least one lesson done. Finished = every lesson done.">
          <DataTable
            columns={[
              { key: "course", label: "Course" },
              { key: "level", label: "Level" },
              { key: "started", label: "Started", align: "right" },
              { key: "finished", label: "Finished", align: "right" },
              { key: "completion", label: "Finish rate", align: "right" },
              { key: "taken", label: "Took exam", align: "right" },
              { key: "passed", label: "Passed", align: "right" },
              { key: "avg", label: "Avg best", align: "right" },
            ]}
            rows={s.courses.map((c) => ({
              course: (
                <Link href={`/learn/${c.id}`} className="font-medium text-ink hover:text-accent hover:underline">
                  {c.title}
                  <span className="block text-[11.5px] font-normal text-ink-3">
                    {c.path} · {c.lessons} lessons
                  </span>
                </Link>
              ),
              level: c.level,
              started: num(c.started),
              finished: num(c.finished),
              completion: pct(rate(c.finished, c.started)),
              taken: num(c.examTaken),
              passed: `${num(c.examPassed)} (${pct(rate(c.examPassed, c.examTaken))})`,
              avg: c.avgBest === null ? "—" : `${Math.round(c.avgBest)}%`,
            }))}
          />
        </Panel>

        <Panel title="Learning paths" subtitle="A certificate is issued when every course exam in the path is passed.">
          <DataTable
            columns={[
              { key: "path", label: "Path" },
              { key: "courses", label: "Courses", align: "right" },
              { key: "certs", label: "Certificates", align: "right" },
            ]}
            rows={s.paths.map((p) => ({ path: p.title, courses: p.courses, certs: num(p.certificates) }))}
          />
        </Panel>
      </div>
    </>
  );
}

export default function LearningPage() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <Learning />
    </Suspense>
  );
}
