ALTER TABLE "audit_event"
    ADD COLUMN "previous_values" JSONB,
    ADD COLUMN "updated_values" JSONB;

ALTER TABLE "inventory_transaction"
    ADD COLUMN "previous_values" JSONB,
    ADD COLUMN "updated_values" JSONB;
