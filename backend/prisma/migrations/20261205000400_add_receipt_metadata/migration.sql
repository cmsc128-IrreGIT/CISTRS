ALTER TABLE "inventory_transaction"
    ADD COLUMN "received_at" DATE,
    ADD COLUMN "supplier_UUID" UUID,
    ADD COLUMN "supplier_name" TEXT;

ALTER TABLE "inventory_transaction"
    ADD CONSTRAINT "inventory_transaction_supplier_UUID_fkey"
    FOREIGN KEY ("supplier_UUID")
    REFERENCES "supplier"("organization_UUID")
    ON DELETE SET NULL
    ON UPDATE CASCADE;
