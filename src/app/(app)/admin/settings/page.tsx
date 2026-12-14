import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { readDiscountLimits } from "@/lib/validation/settings";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  await requirePageUser("settings:manage");
  const hospital = await db.hospital.findFirst();

  return <SettingsForm hospital={hospital} limits={readDiscountLimits(hospital?.settings)} />;
}
