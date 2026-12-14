import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { isLocale, type Locale } from "./locales";

export default getRequestConfig(async ({ locale: explicit }) => {
  // An explicit locale (the bilingual rate board) wins over the visitor's cookie.
  const requested = explicit ?? (await cookies()).get("locale")?.value;
  const locale: Locale = isLocale(requested) ? requested : "en";

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: "Asia/Kolkata",
  };
});
