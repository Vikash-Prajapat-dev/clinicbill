import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/language-toggle";
import { InstallButton } from "@/components/pwa";
import { Button } from "@/components/ui/button";
import { signOut } from "@/auth";
import { requirePageUser } from "@/lib/auth/page-guard";
import { can, type Permission } from "@/lib/auth/permissions";

const LINKS: { href: string; label: string; permission?: Permission }[] = [
  { href: "/dashboard", label: "dashboard" },
  { href: "/bills/new", label: "newBill", permission: "bills:create" },
  { href: "/bills", label: "bills", permission: "bills:read" },
  { href: "/ipd", label: "ipd", permission: "ipd:read" },
  { href: "/dues", label: "dues", permission: "bills:read" },
  { href: "/reports", label: "reports", permission: "reports:read" },
  { href: "/day-close", label: "dayClose", permission: "day:close" },
  { href: "/audit", label: "audit", permission: "audit:read" },
  { href: "/rate-list", label: "rateList", permission: "services:read" },
  { href: "/rate-board", label: "rateBoard", permission: "services:read" },
  { href: "/admin/users", label: "users", permission: "users:manage" },
  { href: "/admin/settings", label: "settings", permission: "settings:manage" },
  { href: "/account", label: "account" },
];

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requirePageUser();
  const t = await getTranslations("nav");
  const roles = await getTranslations("roles");

  async function logout() {
    "use server";
    await signOut({ redirect: false });
    redirect("/login");
  }

  return (
    <>
      <header className="border-b print:hidden">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 p-3">
          <span className="text-primary text-lg font-bold">ClinicBill</span>
          <nav className="flex flex-wrap gap-3 text-sm">
            {LINKS.filter((link) => !link.permission || can(user.role, link.permission)).map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-primary underline-offset-4 hover:underline">
                {t(link.label)}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">
              {user.name} ({roles(user.role)})
            </span>
            <InstallButton />
            <LanguageToggle />
            <form action={logout}>
              <Button type="submit" variant="outline" size="sm">
                {t("signOut")}
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 print:max-w-none print:p-0">{children}</main>
    </>
  );
}
