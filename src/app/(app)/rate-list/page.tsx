import { requirePageUser } from "@/lib/auth/page-guard";
import { can } from "@/lib/auth/permissions";
import { db } from "@/lib/db";
import { RateList } from "./rate-list";

export default async function RateListPage() {
  const user = await requirePageUser("services:read");
  const services = await db.service.findMany({ orderBy: [{ category: "asc" }, { nameEn: "asc" }] });

  return <RateList services={services} canEdit={can(user.role, "services:write")} />;
}
