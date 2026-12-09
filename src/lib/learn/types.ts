/* Content model for the DrillSim learning platform. */

export type FigureId =
  | "value-chain"
  | "petroleum-system"
  | "trap-types"
  | "rig-systems"
  | "circulation"
  | "pressure-window"
  | "casing-program"
  | "bop-stack"
  | "bowtie"
  | "well-profiles"
  | "u-tube"
  | "completion"
  | "distillation"
  | "ipr";

export type Question =
  | { kind: "mc"; q: string; options: string[]; answer: number; why: string }
  | { kind: "num"; q: string; answer: number; tolerance: number; unit: string; why: string };

export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "list"; items: string[]; ordered?: boolean }
  | { t: "eq"; eq: string; where?: [string, string][]; note?: string }
  | { t: "example"; title: string; given: string[]; steps: string[]; answer: string }
  | { t: "callout"; tone: "field" | "tip" | "warn" | "key" | "mistake"; title?: string; text: string }
  | { t: "terms"; items: [string, string][] }
  | { t: "table"; head: string[]; rows: string[][]; caption?: string }
  | { t: "figure"; fig: FigureId; caption: string }
  | { t: "check"; q: Question };

export type Level = "Foundation" | "Intermediate" | "Advanced";

export type Lesson = {
  slug: string;
  title: string;
  minutes: number;
  summary: string;
  objectives: string[];
  blocks: Block[];
  takeaways: string[];
  quiz: Question[];
};

export type Practice = { href: string; label: string };

export type Course = {
  id: string;
  title: string;
  level: Level;
  summary: string;
  outcomes: string[];
  practice?: Practice[];
  lessons: Lesson[];
};

export type PathDef = {
  id: string;
  title: string;
  tagline: string;
  description: string;
  icon: "globe" | "layers" | "crane" | "drill" | "shield" | "factory" | "pipeline" | "hardhat";
  courses: Course[];
};
