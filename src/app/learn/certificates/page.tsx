import type { Metadata } from "next";
import { Certificates } from "@/components/learn/Certificates";
import { PageContainer } from "@/components/ui/Panel";

export const metadata: Metadata = { title: "Certificates" };

export default function Page() {
  return (
    <PageContainer wide>
      <Certificates />
    </PageContainer>
  );
}
