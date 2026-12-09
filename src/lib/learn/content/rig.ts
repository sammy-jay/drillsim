import type { PathDef } from "../types";
import { RIG_SYSTEMS } from "./courses/rig-systems";
import { WELL_EQUIPMENT } from "./courses/well-equipment";

export const RIG: PathDef = {
  id: "rig",
  title: "Rig & Well Equipment",
  tagline: "The machine that builds the well — and the hardware left in it",
  description:
    "Understand how a drilling rig works system by system, how loads are carried by derricks, blocks and wire rope, and how steel, corrosion, tubulars and wellheads are chosen for the well's whole life.",
  icon: "crane",
  courses: [RIG_SYSTEMS, WELL_EQUIPMENT],
};
