import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { PwaSetup } from "@/components/pwa";
import { isDemo } from "@/lib/demo";
import "@fontsource-variable/inter";
import "@fontsource-variable/noto-sans-devanagari";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("title"), description: t("description") };
}

export const viewport: Viewport = { themeColor: "#0f766e" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("demo")]);

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider>
          {isDemo() && (
            <p role="note" className="bg-amber-100 px-3 py-2 text-center text-sm font-semibold text-amber-950 print:hidden">
              {t("banner")}
            </p>
          )}
          {children}
          <PwaSetup />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
