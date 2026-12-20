import type { Metadata } from "next";
import { FieldSimApp } from "@/components/field/FieldSimApp";

export const metadata: Metadata = {
  title: "Field Life: Seismic to Production",
  description:
    "An immersive 3D oilfield campaign: shoot seismic, plan the well, rig up onshore or offshore, drill several wells from one cellar, handle fishing jobs and sidetracks, complete and produce through an EPF or FPSO.",
};

export default function Page() {
  return <FieldSimApp />;
}
