import { expect, type Page } from "@playwright/test";

export const PASSWORD = "ClinicBill@123";
export const PEOPLE = { admin: "9000000001", clerk: "9000000002", accounts: "9000000004" } as const;

/** Counts calls to window.print instead of opening the real print dialog. */
export async function stubPrint(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __prints: number }).__prints = 0;
    window.print = () => {
      (window as unknown as { __prints: number }).__prints++;
    };
  });
}
export const prints = (page: Page) => page.evaluate(() => (window as unknown as { __prints: number }).__prints);

export async function signIn(page: Page, phone: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Mobile number", { exact: true }).fill(phone);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/** Fills the "New patient" form on the bill and admission screens. */
export async function registerPatient(page: Page, name: string, phone: string, age: string, sex: "MALE" | "FEMALE") {
  await page.getByRole("button", { name: "New patient" }).click();
  await page.getByLabel("Patient name", { exact: true }).fill(name);
  await page.getByLabel("Mobile number", { exact: true }).fill(phone);
  await page.getByLabel("Age", { exact: true }).fill(age);
  await page.getByLabel("Sex", { exact: true }).selectOption(sex);
  await page.locator("input[name=consent]").check();
  await page.getByRole("button", { name: "Register" }).click();
  await expect(page.getByText(/UH\d{6}/).first()).toBeVisible();
}

export async function addService(page: Page, search: string) {
  const box = page.getByLabel("Add a service: type its name, then press Enter", { exact: true });
  await box.fill(search);
  await box.press("Enter");
}

/** Yesterday's date in India, as the day-close page expects it. */
export const yesterday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() - 86_400_000));
