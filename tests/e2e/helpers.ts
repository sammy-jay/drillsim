import fs from "node:fs";
import { expect, type Page } from "@playwright/test";
import { OUTBOX } from "../../playwright.config";

export const PASSWORD = "Drill1ng-e2e";

let n = 0;
export const newEmail = (tag: string) => `e2e-${tag}-${Date.now()}-${n++}@example.test`;

type Sent = { to: string; subject: string; text: string };

/** Waits for an email to `to` whose subject matches, and returns the first link in it. */
export async function linkFromEmail(to: string, subject: RegExp): Promise<string> {
  let found: Sent | undefined;
  await expect
    .poll(
      () => {
        const lines = fs.existsSync(OUTBOX) ? fs.readFileSync(OUTBOX, "utf8").trim().split("\n").filter(Boolean) : [];
        found = lines.map((l) => JSON.parse(l) as Sent).reverse().find((m) => m.to === to && subject.test(m.subject));
        return Boolean(found);
      },
      { timeout: 30_000, message: `email "${subject}" to ${to}` },
    )
    .toBe(true);
  const url = found!.text.match(/https?:\/\/\S+/)?.[0];
  expect(url, "link in the email").toBeTruthy();
  return url!;
}

export async function register(page: Page, email: string, name = "E2E Trainee") {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Country").selectOption("GB");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/dashboard/);
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function confirmEmail(page: Page, email: string) {
  await page.goto(await linkFromEmail(email, /confirm/i));
  await expect(page.getByRole("heading", { name: "Email confirmed" })).toBeVisible();
}
