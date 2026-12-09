import type { Metadata } from "next";
import { LearnHome } from "@/components/learn/LearnHome";
import { PageContainer, PageHeader } from "@/components/ui/Panel";

export const metadata: Metadata = {
  title: "Learning Center",
  description: "Learning paths in oil & gas and drilling engineering: lessons, worked examples, quizzes, exams, flashcards and certificates.",
};

export default function Page() {
  return (
    <PageContainer wide>
      <PageHeader
        eyebrow="Learn"
        title="Learning Center"
        description="A complete curriculum from how the industry works to killing a well. Study short, illustrated lessons, check yourself with quizzes and calculations, prove it in course exams — then practise in DrillSim's simulators."
      />
      <LearnHome />
    </PageContainer>
  );
}
