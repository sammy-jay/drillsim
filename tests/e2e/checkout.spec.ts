import { expect, test } from "@playwright/test";
import { confirmEmail, newEmail, register } from "./helpers";

/*
 * Checkout goes as far as the payment provider's page. With Stripe test keys in .env the test
 * expects the redirect to Stripe Checkout; without keys it expects the "not configured" notice.
 * Completing a payment needs the provider's test card and webhook (stripe listen), so that part
 * stays a manual check (see docs/launch-checklist.md).
 */
test("checkout needs a confirmed email, then hands over to the payment page", async ({ page }) => {
  const email = newEmail("checkout");
  await register(page, email);

  await page.goto("/billing");
  await page.getByRole("button", { name: /Continue to .* checkout/ }).click();
  await expect(page.getByText(/Confirm your email address first/)).toBeVisible();

  await confirmEmail(page, email);
  await page.goto("/billing");
  await page.getByRole("button", { name: /Continue to .* checkout/ }).click();
  await expect
    .poll(async () => (/checkout\.stripe\.com/.test(page.url()) ? "stripe" : (await page.getByText(/not configured yet/).count()) ? "not configured" : ""), {
      timeout: 30_000,
    })
    .not.toBe("");
});

test("guests are sent to log in before billing", async ({ page }) => {
  await page.goto("/billing");
  await page.waitForURL(/\/login/);
});
