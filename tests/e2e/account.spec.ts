import { expect, test } from "@playwright/test";
import { PASSWORD, confirmEmail, linkFromEmail, login, newEmail, register } from "./helpers";

test.describe("accounts", () => {
  test("sign up, confirm the email, log out and log back in", async ({ page }) => {
    const email = newEmail("signup");
    await register(page, email);
    await expect(page.getByText("Confirm your email address")).toBeVisible();

    await confirmEmail(page, email);
    await page.goto("/dashboard");
    await expect(page.getByText("Confirm your email address")).toHaveCount(0);

    // A used link can't be reused.
    await page.goto(await linkFromEmail(email, /confirm/i));
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();

    await page.context().clearCookies();
    await login(page, email, "wrong-password-1");
    await expect(page.getByText(/incorrect|invalid|didn.t match/i)).toBeVisible();
    await login(page, email);
    await page.waitForURL(/\/dashboard/);
  });

  test("rejects a second account with the same email", async ({ page }) => {
    const email = newEmail("dupe");
    await register(page, email);
    await page.context().clearCookies();
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Someone Else");
    await page.getByLabel("Email").fill(email.toUpperCase());
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByLabel("Country").selectOption("GB");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/already/i)).toBeVisible();
  });

  test("resets a forgotten password and signs out other sessions", async ({ page, browser }) => {
    const email = newEmail("reset");
    await register(page, email);
    await confirmEmail(page, email);

    // A second device stays signed in until the reset.
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await login(otherPage, email);
    await otherPage.waitForURL(/\/dashboard/);

    await page.context().clearCookies();
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Email me a reset link" }).click();
    await expect(page.getByRole("button", { name: "Send the link again" })).toBeVisible();

    await page.goto(await linkFromEmail(email, /reset/i));
    const fresh = "N3w-passw0rd";
    await page.getByLabel("New password", { exact: true }).fill(fresh);
    await page.getByLabel("Confirm new password").fill(fresh);
    await page.getByRole("button", { name: "Set new password and log in" }).click();
    await page.waitForURL(/\/dashboard\?reset=1/);

    await otherPage.goto("/account");
    await otherPage.waitForURL(/\/login/);
    await other.close();

    await page.context().clearCookies();
    await login(page, email, PASSWORD);
    await expect(page).toHaveURL(/\/login/);
    await login(page, email, fresh);
    await page.waitForURL(/\/dashboard/);
  });

  test("does not reveal whether an email has an account", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(newEmail("nobody"));
    await page.getByRole("button", { name: "Email me a reset link" }).click();
    await expect(page.getByRole("button", { name: "Send the link again" })).toBeVisible();
  });

  test("exports and then deletes an account", async ({ page }) => {
    const email = newEmail("delete");
    await register(page, email);
    await page.goto("/account");

    const res = await page.request.get("/api/account/export");
    expect(res.status()).toBe(200);
    const data = await res.json();
    expect(JSON.stringify(data)).toContain(email);
    expect(JSON.stringify(data)).not.toContain("passwordHash");

    await page.getByLabel("Your password").fill("not-my-password-1");
    await page.getByLabel(/permanently deleted/).check();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByText("That isn't your password.")).toBeVisible();
    await expect(page).toHaveURL(/\/account/);

    await page.getByLabel("Your password").fill(PASSWORD);
    await page.getByLabel(/permanently deleted/).check();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.waitForURL(/account=deleted/);

    await login(page, email);
    await expect(page).toHaveURL(/\/login/);
  });
});
