/** Demo mode: the public site with invented data, wiped every night. No imports: the seed uses this. */
export const isDemo = () => process.env.DEMO_MODE === "true";

/** The nightly reset wipes only a database that holds this hospital. */
export const DEMO_HOSPITAL = "Sanjeevani Demo Hospital";
export const DEMO_PASSWORD = "ClinicBill@123";
export const DEMO_USERS = [
  { name: "Asha Admin", phone: "9000000001", role: "ADMIN" },
  { name: "Charu Clerk", phone: "9000000002", role: "CLERK" },
  { name: "Manoj Clerk", phone: "9000000003", role: "CLERK" },
  { name: "Anil Accounts", phone: "9000000004", role: "ACCOUNTS" },
] as const;
