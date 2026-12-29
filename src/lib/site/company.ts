/*
 * Who runs DrillSim, for the legal pages, the contact page and email footers.
 * Set these in .env once the company and domain are ready; the pages fall back to plain wording.
 */

export const COMPANY = {
  /** Registered company name, e.g. "DrillSim Technologies Ltd". */
  legalName: process.env.COMPANY_LEGAL_NAME?.trim() || "DrillSim",
  /** Registered address, shown in the terms and privacy policy. */
  address: process.env.COMPANY_ADDRESS?.trim() || null,
  /** Public contact address for support, sales and privacy requests. */
  email: process.env.CONTACT_EMAIL?.trim() || null,
};

/** Date the legal pages were last changed. Update it with every change to their wording. */
export const LEGAL_UPDATED = "29 December 2026";
