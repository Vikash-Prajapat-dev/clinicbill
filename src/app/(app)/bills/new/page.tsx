import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { readDiscountLimits } from "@/lib/validation/settings";
import { BillForm } from "./bill-form";

export default async function NewBillPage() {
  const user = await requirePageUser("bills:create");
  const [services, doctors, hospital] = await Promise.all([
    db.service.findMany({
      where: { active: true },
      select: { id: true, nameEn: true, nameHi: true, category: true, ratePaise: true },
      orderBy: [{ category: "asc" }, { nameEn: "asc" }],
    }),
    db.user.findMany({
      where: { role: "DOCTOR", active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.hospital.findFirst({ select: { settings: true } }),
  ]);

  return (
    <BillForm
      services={services}
      doctors={doctors}
      limits={readDiscountLimits(hospital?.settings)}
      role={user.role === "ADMIN" ? "ADMIN" : "CLERK"}
    />
  );
}
