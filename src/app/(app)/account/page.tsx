import { requirePageUser } from "@/lib/auth/page-guard";
import { PasswordForm } from "./password-form";

export default async function AccountPage() {
  await requirePageUser("account:password");
  return <PasswordForm />;
}
