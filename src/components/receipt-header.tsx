import type { Hospital } from "@prisma/client";
import { getTranslations } from "next-intl/server";

/** The hospital's name and details at the head of every printed paper. */
export async function ReceiptHeader({ hospital }: { hospital: Hospital | null }) {
  if (!hospital) return null;
  const t = await getTranslations("receipt");

  return (
    <header className="text-center">
      <h1 className="text-xl font-bold">{hospital.name}</h1>
      <p>{hospital.address}</p>
      <p>
        {hospital.phone} · {t("registrationNo")}: {hospital.registrationNo}
        {hospital.gstin ? ` · GSTIN: ${hospital.gstin}` : ""}
      </p>
    </header>
  );
}
