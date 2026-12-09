import type { PathDef } from "../types";
import { VALUE_CHAIN } from "./courses/value-chain";

export const FOUNDATIONS: PathDef = {
  id: "foundations",
  title: "Industry Foundations",
  tagline: "From buried organic matter to the fuel pump",
  description:
    "Start here. See how the whole oil and gas business fits together — where hydrocarbons come from, how an asset moves from discovery to abandonment, how projects make (or lose) money, and how the industry is changing.",
  icon: "globe",
  courses: [VALUE_CHAIN],
};
