-- AlterTable
-- No screen could create admissions before this migration, so the table is empty.
ALTER TABLE "admissions"
  ADD COLUMN "ward_type_hi" TEXT,
  ADD COLUMN "room_service_id" TEXT,
  ADD COLUMN "room_rate_paise" INTEGER NOT NULL,
  ADD COLUMN "nursing_service_id" TEXT,
  ADD COLUMN "nursing_name" TEXT,
  ADD COLUMN "nursing_name_hi" TEXT,
  ADD COLUMN "nursing_rate_paise" INTEGER;

-- CreateTable
CREATE TABLE "admission_charges" (
    "id" TEXT NOT NULL,
    "admission_id" TEXT NOT NULL,
    "service_id" TEXT,
    "name" TEXT NOT NULL,
    "name_hi" TEXT,
    "category" TEXT NOT NULL,
    "rate_paise" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    "added_by" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),
    "removed_by" TEXT,

    CONSTRAINT "admission_charges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "admission_charges_admission_id_idx" ON "admission_charges"("admission_id");

-- AddForeignKey
ALTER TABLE "admission_charges" ADD CONSTRAINT "admission_charges_admission_id_fkey"
  FOREIGN KEY ("admission_id") REFERENCES "admissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "admissions" ADD CONSTRAINT "admissions_rates_check"
  CHECK ("room_rate_paise" >= 0 AND ("nursing_rate_paise" IS NULL OR "nursing_rate_paise" >= 0));
ALTER TABLE "admission_charges" ADD CONSTRAINT "admission_charges_amount_check"
  CHECK ("qty" > 0 AND "rate_paise" >= 0);

-- One patient, one bed, one live final bill: enforced here so two counters cannot race past it.
CREATE UNIQUE INDEX "admissions_one_per_patient" ON "admissions"("patient_id") WHERE "status" = 'ADMITTED';
CREATE UNIQUE INDEX "admissions_one_per_bed" ON "admissions"(lower("bed_label")) WHERE "status" = 'ADMITTED';
CREATE UNIQUE INDEX "bills_one_final_per_admission" ON "bills"("admission_id")
  WHERE "kind" = 'IPD_FINAL' AND "status" = 'ACTIVE';

CREATE TRIGGER admissions_no_delete BEFORE DELETE ON "admissions" FOR EACH ROW EXECUTE FUNCTION forbid_delete();
CREATE TRIGGER admission_charges_no_delete BEFORE DELETE ON "admission_charges" FOR EACH ROW EXECUTE FUNCTION forbid_delete();
