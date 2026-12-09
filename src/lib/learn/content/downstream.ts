import type { PathDef } from "../types";
import { WELLHEAD_TO_CUSTOMER } from "./courses/wellhead-to-customer";

export const DOWNSTREAM: PathDef = {
  id: "downstream",
  title: "Midstream & Downstream",
  tagline: "From the wellhead to the customer",
  description:
    "Follow hydrocarbons after they leave the field: gathering, pipelines, storage, gas processing and LNG, crude quality and pricing, refining, products, petrochemicals and distribution.",
  icon: "pipeline",
  courses: [WELLHEAD_TO_CUSTOMER],
};
