/*
 * Quotes from real customers, shown on the landing page. The section stays hidden while this is
 * empty. Only add a quote with the person's written permission to use their name, role and
 * company, and keep the wording as they approved it.
 *
 *   { quote: "…", name: "Ada Obi", role: "Training Superintendent", org: "Example Drilling Ltd" }
 */
export type Testimonial = { quote: string; name: string; role: string; org: string };

export const TESTIMONIALS: Testimonial[] = [];
