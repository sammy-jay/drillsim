import type { PathDef } from "../types";
import { PRESSURE_FUNDAMENTALS } from "./courses/pressure-fundamentals";
import { KICKS } from "./courses/kicks";
import { KILL_METHODS } from "./courses/kill-methods";
import { WC_EQUIPMENT } from "./courses/wc-equipment";

export const WELL_CONTROL: PathDef = {
  id: "well-control",
  title: "Well Control",
  tagline: "Keep formation fluids where they belong",
  description:
    "Pressure fundamentals, why kicks happen, how to detect and shut them in, how to kill a well with the Driller's and Wait & Weight methods, and the equipment that makes it possible.",
  icon: "shield",
  courses: [PRESSURE_FUNDAMENTALS, KICKS, KILL_METHODS, WC_EQUIPMENT],
};
