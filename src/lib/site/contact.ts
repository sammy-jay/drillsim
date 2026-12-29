import * as z from "zod";

/** Contact-form topics. "team" is the route for company and training-provider purchases. */
export const TOPICS = [
  { id: "team", label: "Team licence or quote" },
  { id: "support", label: "Help with my account" },
  { id: "billing", label: "Billing or a refund" },
  { id: "privacy", label: "Privacy or my data" },
  { id: "other", label: "Something else" },
] as const;

export type Topic = (typeof TOPICS)[number]["id"];

export const isTopic = (v: unknown): v is Topic => TOPICS.some((t) => t.id === v);

export const ContactSchema = z.object({
  name: z.string().trim().min(2, { error: "Enter your name." }).max(80),
  email: z.email({ error: "Enter a valid email address." }).trim().max(254),
  topic: z.string().refine(isTopic, { error: "Choose what this is about." }),
  organisation: z.string().trim().max(120).optional().default(""),
  teamSize: z.string().trim().max(40).optional().default(""),
  message: z.string().trim().min(10, { error: "Tell us a little more (at least 10 characters)." }).max(4000, { error: "Keep it under 4,000 characters." }),
});
