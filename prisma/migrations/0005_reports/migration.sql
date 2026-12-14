-- When a bill was cancelled, for reports and exports. Earlier ones are read from the audit log.
ALTER TABLE "bills" ADD COLUMN "cancelled_at" TIMESTAMP(3);
UPDATE "bills" b SET "cancelled_at" = COALESCE(
  (SELECT max(a."at") FROM "audit_logs" a WHERE a."action" = 'BILL_CANCEL' AND a."entity_id" = b."id"),
  b."created_at")
WHERE b."status" = 'CANCELLED';

ALTER TABLE "day_closes" ADD COLUMN "closed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE TRIGGER day_closes_no_delete BEFORE DELETE ON "day_closes" FOR EACH ROW EXECUTE FUNCTION forbid_delete();
