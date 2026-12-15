import { expect, test } from "@playwright/test";
import { PEOPLE, signIn } from "./helpers";

test("the landing page is public, in English and Hindi", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Correct bills in under a minute." })).toBeVisible();
  await expect(page.getByText("Rupees Seven Hundred Fifty Only")).toBeVisible();
  await context.addCookies([{ name: "locale", value: "hi", url: page.url() }]);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("एक मिनट");
});

test("a signed-out visitor is sent to sign in", async ({ page }) => {
  await page.goto("/bills");
  await expect(page).toHaveURL(/\/login/);
});

test("a clerk cannot read users or settings, even by typing the address", async ({ page }) => {
  await signIn(page, PEOPLE.clerk);
  expect((await page.request.get("/api/users")).status()).toBe(403);
  expect((await page.request.get("/api/reports/collection?from=2026-01-01&to=2026-01-02")).status()).toBe(403);
});

test("an admin sees Hindi on every main screen after switching language", async ({ page, context }) => {
  await signIn(page, PEOPLE.admin);
  await context.addCookies([{ name: "locale", value: "hi", url: page.url() }]);
  for (const path of ["/dashboard", "/bills", "/ipd", "/rate-list", "/reports", "/dues", "/audit", "/admin/users", "/admin/settings"]) {
    await page.goto(path);
    await expect(page.locator("main")).toContainText(/[\u0900-\u097F]/);
  }
});
