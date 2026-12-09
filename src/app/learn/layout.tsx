import { LearnSync } from "@/components/learn/LearnSync";

export default function LearnLayout({ children }: LayoutProps<"/learn">) {
  return (
    <>
      <LearnSync />
      {children}
    </>
  );
}
