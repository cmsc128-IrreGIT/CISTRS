-- Preserve all existing rows. If any normalized identities collide, abort rather than merge records.
BEGIN;
CREATE UNIQUE INDEX "flight_status_normalized_identity_uq" ON "flight_status" (lower(btrim(regexp_replace("status_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "flight_type_normalized_identity_uq" ON "flight_type" (lower(btrim(regexp_replace("type_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "delay_category_normalized_identity_uq" ON "delay_category" (lower(btrim(regexp_replace("category_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "personnel_category_normalized_identity_uq" ON "personnel_category" (lower(btrim(regexp_replace("category_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "inventory_location_normalized_identity_uq" ON "inventory_location" (lower(btrim(regexp_replace("location_name", '[[:space:]]+', ' ', 'g'))), lower(btrim(regexp_replace("storage_area", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "organization_normalized_identity_uq" ON "organization" (lower(btrim(regexp_replace("organization_name", '[[:space:]]+', ' ', 'g'))), lower(btrim(regexp_replace("organization_location", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "reference_option_normalized_identity_uq" ON "reference_option" ("catalog", lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))));
COMMIT;
