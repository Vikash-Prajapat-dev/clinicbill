/** Loads demo data into an empty database. Safe to run twice (it does nothing the second time). */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEMO_PASSWORD, DEMO_USERS } from "../src/lib/demo";
import { seedDemo } from "../src/lib/demo-seed";
import { formatPaise } from "../src/lib/money";

const db = new PrismaClient();

async function main(): Promise<void> {
  if ((await db.user.count()) > 0) {
    console.log("Database already has users. Nothing to seed.");
    return;
  }
  const passwordHash = await bcrypt.hash(process.env.SEED_PASSWORD || DEMO_PASSWORD, 12);
  const seeded = await db.$transaction((tx) => seedDemo(tx, passwordHash), { timeout: 60_000 });
  console.log(`Seeded ${seeded.services} services, ${seeded.patients} patients, ${seeded.bills} bills.`);
  console.log(`Total of active bills: ${formatPaise(seeded.billedPaise)}`);
  console.log(`Demo logins: ${DEMO_USERS.map((u) => `${u.role} ${u.phone}`).join(", ")}`);
  console.log("Password: the SEED_PASSWORD value, or the default in README.md. Change it before real use.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
