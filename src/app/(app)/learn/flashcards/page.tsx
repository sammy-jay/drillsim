import type { Metadata } from "next";
import { Flashcards } from "@/components/learn/Flashcards";
import { PageContainer } from "@/components/ui/Panel";

export const metadata: Metadata = { title: "Flashcards" };

export default function Page() {
  return (
    <PageContainer wide>
      <Flashcards />
    </PageContainer>
  );
}
