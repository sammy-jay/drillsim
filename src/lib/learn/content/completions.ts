import type { PathDef } from "../types";
import { COMPLETIONS_COURSE } from "./courses/completions";
import { PRODUCTION } from "./courses/production";

export const COMPLETIONS: PathDef = {
  id: "completions",
  title: "Completions & Production",
  tagline: "Turn a drilled hole into a producing well — and keep it producing",
  description:
    "How completions are designed and installed, how wells flow and are lifted, how reservoirs are stimulated and swept, and how facilities, intervention and decommissioning close the loop.",
  icon: "factory",
  courses: [COMPLETIONS_COURSE, PRODUCTION],
};
