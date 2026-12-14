/** The public face of the product (SPEC section 11). */
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { formatPaise } from "@/lib/money";
import { amountInWords } from "@/lib/money-words";
import { ADMIN_GUIDE_URL, CONTACT_EMAIL, GITHUB_URL } from "@/lib/site";

const RECEIPT = [
  { key: "consultation", paise: 30000 },
  { key: "cbc", paise: 25000 },
  { key: "ecg", paise: 20000 },
] as const;
const STEPS = ["pick", "pay", "print"] as const;
const FEATURES = ["rateList", "opdIpd", "advances", "dues", "dayClose", "languages", "csv"] as const;
const AUDIENCES = ["hospitals", "nursing", "polyclinics", "dentalEye"] as const;
const FAQ = ["free", "internet", "gst", "thermal"] as const;

const SOURCES = {
  rates:
    "https://medicaldialogues.in/amp/news/health/hospital-diagnostics/mandatory-display-of-charges-by-private-hospitals-under-clinical-establishments-act-mos-health-160239",
  insurers:
    "https://theprint.in/economy/cashless-claims-within-an-hour-and-discharge-from-hospital-in-3-hours-says-irdais-master-circular/2107998",
};

const INSTALL = `git clone ${GITHUB_URL}.git && cd clinicbill
cp .env.example .env
docker compose up -d`;

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="border-t py-12">
      <div className="mx-auto max-w-5xl space-y-6 px-5">
        <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
        {children}
      </div>
    </section>
  );
}

const link = "text-primary underline underline-offset-4";

export default async function LandingPage() {
  const [t, locale] = await Promise.all([getTranslations("landing"), getLocale()]);
  const total = RECEIPT.reduce((sum, line) => sum + line.paise, 0);

  return (
    <div className="text-lg">
      <header className="mx-auto flex max-w-5xl items-center gap-3 px-5 py-4">
        <span className="text-primary mr-auto text-xl font-bold">ClinicBill</span>
        <Link href="/login" className={`${link} text-base`}>
          {t("signIn")}
        </Link>
        <LanguageToggle />
      </header>

      <main>
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-5 py-10 md:grid-cols-2">
          <div className="space-y-6">
            <h1 className="text-4xl leading-tight font-bold sm:text-5xl">{t("hero.title")}</h1>
            <p className="text-muted-foreground text-xl">{t("hero.sub")}</p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" asChild>
                <Link href="/login">{t("hero.demo")}</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <a href="#install">{t("hero.install")}</a>
              </Button>
            </div>
          </div>

          <figure aria-label={t("receipt.label")} className="mx-auto w-full max-w-sm rounded-lg border p-5 text-base shadow-lg">
            <p className="text-center font-bold">{t("receipt.hospital")}</p>
            <p className="text-muted-foreground border-b pb-2 text-center text-sm">{t("receipt.billNo")}</p>
            <table className="w-full">
              <tbody>
                {RECEIPT.map((line) => (
                  <tr key={line.key}>
                    <td className="py-1">{t(`receipt.${line.key}`)}</td>
                    <td className="py-1 text-right tabular-nums">{formatPaise(line.paise)}</td>
                  </tr>
                ))}
                <tr className="border-t font-bold">
                  <td className="py-2">{t("receipt.total")}</td>
                  <td className="py-2 text-right tabular-nums">{formatPaise(total)}</td>
                </tr>
              </tbody>
            </table>
            <p className="bg-accent text-accent-foreground rounded-md p-2 text-sm">
              {amountInWords(total, locale === "hi" ? "hi" : "en")}
            </p>
          </figure>
        </div>

        <Section title={t("problem.title")}>
          <p>{t("problem.paper")}</p>
          <ul className="space-y-3">
            {(["rates", "insurers"] as const).map((item) => (
              <li key={item}>
                {t(`problem.${item}`)}{" "}
                <a href={SOURCES[item]} className={`${link} text-base`} rel="noopener noreferrer">
                  {t(`problem.${item}Source`)}
                </a>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={t("how.title")}>
          <ol className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step} className="space-y-2 rounded-lg border p-4">
                <span className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-full font-bold">
                  {index + 1}
                </span>
                <h3 className="font-semibold">{t(`how.${step}`)}</h3>
                <p className="text-muted-foreground text-base">{t(`how.${step}Text`)}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section title={t("features.title")}>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => (
              <li key={feature} className="space-y-1 rounded-lg border p-4">
                <h3 className="text-primary font-semibold">{t(`features.${feature}`)}</h3>
                <p className="text-muted-foreground text-base">{t(`features.${feature}Text`)}</p>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={t("who.title")}>
          <ul className="flex flex-wrap gap-3">
            {AUDIENCES.map((audience) => (
              <li key={audience} className="bg-accent text-accent-foreground rounded-full px-4 py-2 font-medium">
                {t(`who.${audience}`)}
              </li>
            ))}
          </ul>
        </Section>

        <div className="bg-primary text-primary-foreground py-12">
          <div className="mx-auto max-w-5xl space-y-3 px-5">
            <h2 className="text-2xl font-bold sm:text-3xl">{t("privacy.title")}</h2>
            <p>{t("privacy.text")}</p>
          </div>
        </div>

        <Section id="install" title={t("install.title")}>
          <p>{t("install.need")}</p>
          <pre
            // Long commands scroll inside the box on a phone, so it must be reachable by keyboard.
            tabIndex={0}
            className="overflow-x-auto rounded-lg bg-slate-900 p-4 text-sm text-slate-100"
          >
            <code>{INSTALL}</code>
          </pre>
          <p className="text-base">{t("install.note")}</p>
          <p>
            <a href={ADMIN_GUIDE_URL} className={link}>
              {t("install.guide")}
            </a>
          </p>
        </Section>

        <Section title={t("faq.title")}>
          <div className="space-y-3">
            {FAQ.map((question) => (
              <details key={question} className="rounded-lg border p-4">
                <summary className="cursor-pointer font-semibold">{t(`faq.${question}`)}</summary>
                <p className="text-muted-foreground mt-2 text-base">{t(`faq.${question}Answer`)}</p>
              </details>
            ))}
          </div>
        </Section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl flex-wrap gap-x-6 gap-y-2 px-5 py-6 text-base">
          <a href={GITHUB_URL} className={link}>
            {t("footer.github")}
          </a>
          <span>{t("footer.licence")}</span>
          <a href={`mailto:${CONTACT_EMAIL}`} className={link}>
            {CONTACT_EMAIL}
          </a>
        </div>
      </footer>
    </div>
  );
}
