import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

const LOCALES = ["en", "hi"] as const;
type Locale = (typeof LOCALES)[number];

function isLocale(value: string | undefined): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export default getRequestConfig(async () => {
  const requested = (await cookies()).get("locale")?.value;
  const locale: Locale = isLocale(requested) ? requested : "en";

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: "Asia/Kolkata",
  };
});
