import type { PathDef } from "../types";
import { PETROLEUM_SYSTEMS } from "./courses/petroleum-systems";
import { EXPLORATION } from "./courses/exploration";
import { WELL_GEOLOGY } from "./courses/well-geology";
import { FORMATION_EVALUATION } from "./courses/formation-evaluation";

export const SUBSURFACE: PathDef = {
  id: "subsurface",
  title: "Subsurface & Exploration",
  tagline: "Find it, measure it, and understand the rock you drill",
  description:
    "Learn how geoscientists find oil and gas, how volumes and risks are estimated, and what a well engineer must understand about the rocks, stresses and logs behind every well plan.",
  icon: "layers",
  courses: [PETROLEUM_SYSTEMS, EXPLORATION, WELL_GEOLOGY, FORMATION_EVALUATION],
};
