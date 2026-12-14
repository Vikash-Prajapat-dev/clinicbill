import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { ROOM_CATEGORY } from "@/lib/ipd";
import { AdmitForm } from "./admit-form";

export default async function AdmitPage() {
  await requirePageUser("ipd:manage");
  const [rooms, doctors] = await Promise.all([
    db.service.findMany({
      where: { active: true, category: ROOM_CATEGORY },
      select: { id: true, nameEn: true, nameHi: true, ratePaise: true },
      orderBy: { nameEn: "asc" },
    }),
    db.user.findMany({
      where: { role: "DOCTOR", active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return <AdmitForm rooms={rooms} doctors={doctors} />;
}
