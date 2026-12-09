import type { PathDef } from "../types";
import { HSE_MANAGEMENT } from "./courses/hse-management";
import { WELL_PLANNING } from "./courses/well-planning";

export const HSE: PathDef = {
  id: "hse",
  title: "HSE & Well Delivery",
  tagline: "Work safely, plan well, report clearly",
  description:
    "Health, safety and environmental management on the rig and in the office, plus the planning, cost control and daily reporting that turn a well design into a delivered well.",
  icon: "hardhat",
  courses: [HSE_MANAGEMENT, WELL_PLANNING],
};
