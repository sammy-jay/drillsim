import type { Metadata } from "next";
import { TrainingApp } from "@/components/training/TrainingApp";

export const metadata: Metadata = {
  title: "Rig training: walk the rig, hazard hunt and kick drill",
  description:
    "Walk a land rig in first person, find the hazards on the location, and run a scored kick drill at the driller's console. Results can go to your company workspace.",
};

export default function Page() {
  return <TrainingApp />;
}
