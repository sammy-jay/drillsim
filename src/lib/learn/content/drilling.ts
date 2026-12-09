import type { PathDef } from "../types";
import { DRILLSTRING } from "./courses/drillstring";
import { BITS } from "./courses/bits";
import { DRILLING_FLUIDS } from "./courses/drilling-fluids";
import { HYDRAULICS } from "./courses/hydraulics";
import { DIRECTIONAL } from "./courses/directional";
import { CASING_DESIGN } from "./courses/casing-design";
import { CEMENTING } from "./courses/cementing";

export const DRILLING: PathDef = {
  id: "drilling",
  title: "Drilling Engineering",
  tagline: "Design and drill the hole safely, efficiently and to plan",
  description:
    "The core of well engineering: the drill string and bits, drilling fluids and hydraulics, directional drilling, casing design and cementing — each linked to a DrillSim tool where you can practise.",
  icon: "drill",
  courses: [DRILLSTRING, BITS, DRILLING_FLUIDS, HYDRAULICS, DIRECTIONAL, CASING_DESIGN, CEMENTING],
};
