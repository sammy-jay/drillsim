import type { Metadata } from "next";
import { FieldSimApp } from "@/components/field/FieldSimApp";

export const metadata: Metadata = {
  title: "Field Life demo: an onshore campaign, no account needed",
  description:
    "Play the onshore Field Life campaign in your browser: shoot seismic, plan and drill the well, handle kicks and fishing jobs, then complete and produce. No account needed.",
};

/** Public guest demo: the onshore campaign, saved in this browser only. */
export default function DemoPage() {
  return <FieldSimApp demo />;
}
