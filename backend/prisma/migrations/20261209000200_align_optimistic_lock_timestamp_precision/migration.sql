-- Optimistic lock tokens are round-tripped through JavaScript Date (milliseconds).
-- Truncate existing fractional microseconds, preserving the previously exposed Date.
-- Keep defaults, NOT NULL, foreign keys, audit history and exact equality predicates.
-- PostgreSQL enforces millisecond precision on future inserts and updates.
BEGIN;
ALTER TABLE "employee" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
ALTER TABLE "part" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
ALTER TABLE "aircraft" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
ALTER TABLE "aircraft_compliance_record" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
ALTER TABLE "ad_record" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
ALTER TABLE "cpcp_task" ALTER COLUMN "last_updated" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "last_updated");
ALTER TABLE "flight_sector" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
ALTER TABLE "fuel_transaction" ALTER COLUMN "updated_at" TYPE TIMESTAMPTZ(3)
    USING date_trunc('milliseconds', "updated_at");
COMMIT;
