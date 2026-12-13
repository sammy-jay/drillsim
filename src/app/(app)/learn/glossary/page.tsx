import type { Metadata } from "next";
import { GlossaryView } from "@/components/learn/GlossaryView";
import { PageContainer } from "@/components/ui/Panel";

export const metadata: Metadata = { title: "Glossary" };

export default function Page() {
  return (
    <PageContainer wide>
      <GlossaryView />
    </PageContainer>
  );
}
