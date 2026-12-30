/*
 * Technical review of the curriculum. Add an entry once a qualified drilling engineer has
 * reviewed and signed off courses (use `npm run content:review` to give them the material).
 * The course pages and the landing page show the reviewer only when there is an entry.
 *
 * Example:
 *   { name: "Jane Doe", role: "Senior Drilling Engineer, 18 years offshore", courses: "all", date: "2027-01-20" }
 */

export type Reviewer = {
  name: string;
  /** Role and experience as they want it shown. */
  role: string;
  /** "all", or the ids of the courses they signed off. */
  courses: "all" | string[];
  /** Date of the sign-off, YYYY-MM-DD. */
  date: string;
};

export const REVIEWERS: Reviewer[] = [];

export const reviewersFor = (courseId: string) => REVIEWERS.filter((r) => r.courses === "all" || r.courses.includes(courseId));
