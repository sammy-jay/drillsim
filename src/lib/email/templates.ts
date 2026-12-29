import "server-only";
import { COMPANY } from "@/lib/site/company";
import type { Email } from "./send";

/*
 * The emails DrillSim sends. Each has an HTML version (simple, table-free, inline styles so mail
 * clients keep them) and a plain-text version.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(heading: string, paragraphs: string[], button?: { label: string; url: string }, after: string[] = []) {
  const p = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#33332f">${t}</p>`;
  const btn = button
    ? `<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#d9480f;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 20px;border-radius:10px">${esc(button.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12.5px;line-height:1.5;color:#777770">If the button doesn't work, copy this link into your browser:<br><span style="word-break:break-all;color:#555550">${esc(button.url)}</span></p>`
    : "";
  const contact = COMPANY.email ? ` · <a href="mailto:${esc(COMPANY.email)}" style="color:#777770">${esc(COMPANY.email)}</a>` : "";
  return `<!doctype html><html><body style="margin:0;background:#f4f4f1;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <div style="font-size:17px;font-weight:700;color:#16160f;margin-bottom:20px"><span style="display:inline-block;width:22px;height:22px;border-radius:6px;background:#d9480f;vertical-align:-5px;margin-right:8px"></span>DrillSim</div>
    <div style="background:#ffffff;border:1px solid #e4e4de;border-radius:16px;padding:28px">
      <h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:#16160f">${esc(heading)}</h1>
      ${paragraphs.map(p).join("")}${btn}${after.map(p).join("")}
    </div>
    <p style="margin:18px 4px 0;font-size:12px;line-height:1.5;color:#8a8a83">${esc(COMPANY.legalName)}${contact}</p>
  </div></body></html>`;
}

function plain(heading: string, paragraphs: string[], button?: { label: string; url: string }, after: string[] = []) {
  const strip = (t: string) => t.replace(/<[^>]+>/g, "");
  return [heading, "", ...paragraphs.map(strip), ...(button ? ["", `${button.label}: ${button.url}`, ""] : []), ...after.map(strip), "", `— ${COMPANY.legalName}`].join("\n");
}

function build(to: string, subject: string, heading: string, paragraphs: string[], button?: { label: string; url: string }, after: string[] = []): Email {
  return { to, subject, html: layout(heading, paragraphs, button, after), text: plain(heading, paragraphs, button, after) };
}

export function verifyEmail(to: string, name: string, url: string) {
  return build(
    to,
    "Confirm your email address",
    `Welcome to DrillSim, ${name}`,
    ["Please confirm this is your email address. It lets you reset your password, receive receipts and join your company's workspace."],
    { label: "Confirm my email", url },
    ["The link works for 48 hours. If you didn't create a DrillSim account, you can ignore this email."],
  );
}

export function resetPasswordEmail(to: string, name: string, url: string) {
  return build(
    to,
    "Reset your DrillSim password",
    "Reset your password",
    [`Hi ${name}, we received a request to reset the password for your DrillSim account.`],
    { label: "Choose a new password", url },
    ["The link works for 60 minutes and can be used once. If you didn't ask for this, ignore this email: your password won't change."],
  );
}

export function passwordChangedEmail(to: string, name: string, supportUrl: string) {
  return build(
    to,
    "Your DrillSim password was changed",
    "Your password was changed",
    [
      `Hi ${name}, the password for your DrillSim account was just changed and every other device was signed out.`,
      `If this wasn't you, reset your password straight away and <a href="${esc(supportUrl)}">contact us</a>.`,
    ],
  );
}

export function accountDeletedEmail(to: string, name: string) {
  return build(to, "Your DrillSim account was deleted", "Your account was deleted", [
    `Hi ${name}, your DrillSim account and the learning data stored with it have been deleted, as you asked.`,
    "Any subscription on the account was cancelled. Payment records stay with our payment provider, as the law requires.",
    "Thank you for learning with DrillSim. You're welcome back any time.",
  ]);
}

export function contactEmail(to: string, from: { name: string; email: string; organisation: string; teamSize: string; topic: string; message: string }) {
  const rows = [
    `<strong>From:</strong> ${esc(from.name)} &lt;${esc(from.email)}&gt;`,
    `<strong>Topic:</strong> ${esc(from.topic)}`,
    ...(from.organisation ? [`<strong>Organisation:</strong> ${esc(from.organisation)}`] : []),
    ...(from.teamSize ? [`<strong>Team size:</strong> ${esc(from.teamSize)}`] : []),
    esc(from.message).replace(/\n/g, "<br>"),
  ];
  return { ...build(to, `[DrillSim contact] ${from.topic}: ${from.name}`, "New message from the contact form", rows), replyTo: from.email };
}
