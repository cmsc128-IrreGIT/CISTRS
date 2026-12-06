ALTER TABLE "part"
    ADD COLUMN "decommissioned_at" TIMESTAMPTZ(6),
    ADD COLUMN "decommissioned_by" UUID,
    ADD COLUMN "decommission_reason" TEXT;

ALTER TABLE "part"
    ADD CONSTRAINT "part_decommission_state_consistent" CHECK (
        (
            "decommissioned_at" IS NULL
            AND "decommissioned_by" IS NULL
            AND "decommission_reason" IS NULL
        )
        OR (
            "decommissioned_at" IS NOT NULL
            AND "decommissioned_by" IS NOT NULL
            AND "decommission_reason" IS NOT NULL
            AND length(btrim("decommission_reason")) > 0
        )
    );

ALTER TABLE "part"
    ADD CONSTRAINT "part_decommissioned_by_fkey"
    FOREIGN KEY ("decommissioned_by")
    REFERENCES "employee"("emp_UUID")
    ON DELETE RESTRICT
    ON UPDATE CASCADE;

CREATE INDEX "part_decommissioned_at_idx" ON "part"("decommissioned_at");
