import { expect, test } from "@playwright/test";
import { PEOPLE, signIn, yesterday } from "./helpers";

test("day-end close: a cash difference needs a note, then the day is final", async ({ page }) => {
  await signIn(page, PEOPLE.accounts);
  await page.goto(`/day-close?date=${yesterday()}`);

  await page.getByLabel("Cash counted (₹)", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Close the day" }).click();
  await expect(page.getByText("Say why the cash does not match")).toBeVisible();

  await page.getByLabel("Note", { exact: true }).fill("Counted short in the browser test");
  await page.getByRole("button", { name: "Close the day" }).click();
  await expect(page.getByText("cannot be changed")).toBeVisible();
  await page.getByRole("button", { name: "Yes, close this day" }).click();
  await expect(page.locator("main")).toContainText("Closed by");
});
