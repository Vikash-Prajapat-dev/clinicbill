import { requirePageUser } from "@/lib/auth/page-guard";
import { db } from "@/lib/db";
import { UserAdmin } from "./user-admin";

export default async function UsersPage() {
  const me = await requirePageUser("users:manage");
  const users = await db.user.findMany({
    select: { id: true, name: true, phone: true, role: true, active: true },
    orderBy: { name: "asc" },
  });

  return <UserAdmin users={users} currentUserId={me.id} />;
}
