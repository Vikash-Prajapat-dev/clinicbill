import { withRole } from "@/lib/auth/api-guard";
import { db } from "@/lib/db";
import { toServicesCsv } from "@/lib/services-csv";

export const dynamic = "force-dynamic";

export const GET = withRole("services:read", async () => {
  const services = await db.service.findMany({ orderBy: [{ category: "asc" }, { nameEn: "asc" }] });
  return new Response(toServicesCsv(services), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="rate-list.csv"',
    },
  });
});
