import { expect, test } from "@playwright/test";
import { addService, PEOPLE, prints, registerPatient, signIn, stubPrint } from "./helpers";

test("IPD: admit, charge, advance, interim bill, discharge, final bill, refund", async ({ page }) => {
  await stubPrint(page);
  await signIn(page, PEOPLE.clerk);
  await page.goto("/ipd/new");
  await registerPatient(page, "Ward Testwala", "9000000811", "52", "FEMALE");
  await page.getByLabel("Bed", { exact: true }).fill("R-6");
  const room = page.getByLabel("Room charge per day", { exact: true });
  await room.selectOption((await room.locator("option", { hasText: "General ward" }).first().getAttribute("value"))!);
  await page.getByRole("button", { name: "Admit patient" }).click();
  await expect(page).toHaveURL(/\/ipd\/c[a-z0-9]+/);
  const stay = new URL(page.url()).pathname;

  await page.getByLabel("Qty", { exact: true }).fill("3");
  await addService(page, "Complete blood");
  await expect(page.getByText("Complete blood count")).toBeVisible();

  await page.getByLabel("Amount (₹)", { exact: true }).fill("5000");
  await page.getByRole("button", { name: "Take advance" }).click();
  await expect(page).toHaveURL(/\/slips\//);
  await expect.poll(() => prints(page)).toBe(1);
  await expect(page.locator("article")).toContainText("₹5,000.00");

  await page.goto(stay);
  await expect(page.getByText("Advance above total")).toBeVisible();
  await page.getByRole("button", { name: "Print interim bill" }).click();
  await expect(page).toHaveURL(/\/bills\//);
  await expect.poll(() => prints(page)).toBe(1);

  await page.goto(stay);
  await page.getByRole("button", { name: "Discharge and make final bill" }).click();
  await page.getByLabel("Discount", { exact: true }).fill("100");
  await expect(page.getByText("To refund")).toBeVisible();
  await page.getByRole("button", { name: "Make final bill and print" }).click();
  await expect(page).toHaveURL(/\/bills\//);
  await expect.poll(() => prints(page)).toBe(1);
  const finalBill = new URL(page.url()).pathname;
  // Only accounts and admins may give the refund: the clerk is not offered it.
  const bill = page.locator("article");
  await expect(bill).toContainText("₹1,950.00"); // 800 room + 400 nursing + 3 x 250 tests
  await expect(bill).toContainText("₹1,850.00"); // after the 100 discount
  await expect(bill).toContainText("Refund due");
  await expect(bill).toContainText("₹3,150.00"); // 5,000 advance less 1,850
  await expect(page.getByRole("button", { name: "Give refund" })).toHaveCount(0);

  await signIn(page, PEOPLE.accounts);
  await page.goto(finalBill);
  await page.getByRole("button", { name: "Give refund" }).click();
  await expect(page).toHaveURL(/\/slips\//);
  await expect(page.locator("article")).toContainText("Refund");
});
