import { expect, test } from "@playwright/test";
import { addService, PEOPLE, PASSWORD, prints, registerPatient, signIn, stubPrint } from "./helpers";

test("OPD bill: register, discount with admin approval, part payment, print preview, collect, cancel with reason", async ({ page }) => {
  await stubPrint(page);
  await signIn(page, PEOPLE.clerk);
  await page.goto("/bills/new");
  await registerPatient(page, "Opd Testwala", "9000000801", "41", "MALE");

  await addService(page, "Complete blood");
  await addService(page, "ECG");
  await page.getByLabel("Discount in", { exact: true }).selectOption("percent");
  await page.getByLabel("Discount", { exact: true }).fill("20");
  await expect(page.getByText("an admin must approve")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save and print" })).toBeDisabled();
  await page.getByLabel("Admin mobile number", { exact: true }).fill(PEOPLE.admin);
  await page.getByLabel("Admin password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Amount received (blank = full)", { exact: true }).fill("200");
  await page.getByRole("button", { name: "Save and print" }).click();

  await expect(page).toHaveURL(/\/bills\/c[a-z0-9]+/);
  await expect.poll(() => prints(page)).toBe(1);
  const receipt = page.locator("article");
  await expect(receipt).toContainText("Opd Testwala");
  await expect(receipt).toContainText("₹360.00"); // 450 less 20%
  await expect(receipt).toContainText("Balance due");
  await expect(receipt).toContainText("Only"); // amount in words

  // Print preview: the browser's own PDF of the page, on each paper size.
  for (const size of ["A5", "80 mm thermal", "A4"]) {
    await page.getByRole("button", { name: size }).click();
    await page.emulateMedia({ media: "print" });
    expect((await page.pdf({ preferCSSPageSize: true })).subarray(0, 4).toString()).toBe("%PDF");
    await page.emulateMedia({ media: "screen" });
  }

  await page.getByRole("button", { name: "Collect payment" }).click();
  await expect(page.getByText("Balance due")).toHaveCount(0);

  await page.getByRole("button", { name: "Cancel this bill" }).click();
  await page.getByLabel("Reason for cancelling", { exact: true }).fill("Entered by mistake");
  await page.getByRole("button", { name: "Cancel bill" }).click();
  await expect(receipt).toContainText("CANCELLED");
  await expect(receipt).toContainText("Returned");
});

test("a bill's total is the sum of its lines, to the paisa", async ({ page }) => {
  await signIn(page, PEOPLE.clerk);
  await page.goto("/bills/new");
  await registerPatient(page, "Sum Testwala", "9000000802", "30", "FEMALE");
  await addService(page, "Complete blood");
  await addService(page, "ECG");
  await expect(page.getByText("₹450.00").first()).toBeVisible();
});
