/** Creates the first ADMIN on a real install, without any demo data. */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { newPassword } from "../src/lib/validation/user";

const db = new PrismaClient();

async function main() {
  const { ADMIN_NAME: name, ADMIN_PHONE: phone, ADMIN_PASSWORD: password } = process.env;
  if (!name || !phone || !/^[6-9]\d{9}$/.test(phone) || !newPassword.safeParse(password).success) {
    throw new Error("Set ADMIN_NAME, ADMIN_PHONE (10 digits) and ADMIN_PASSWORD (8 characters or more).");
  }
  if ((await db.user.count({ where: { role: "ADMIN", active: true } })) > 0) {
    throw new Error("An admin already exists. Ask them to add you under Users.");
  }
  await db.user.create({ data: { name, phone, role: "ADMIN", passwordHash: await hashPassword(password!) } });
  console.log(`Admin ${phone} created. Sign in and fill in Hospital settings.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
