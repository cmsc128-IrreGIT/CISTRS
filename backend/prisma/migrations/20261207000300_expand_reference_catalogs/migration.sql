-- Preserve existing operational records. Abort rather than merge duplicate catalog identities.
BEGIN;
CREATE UNIQUE INDEX "aircraft_type_normalized_identity_uq" ON "aircraft_type" (lower(btrim(regexp_replace("type_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "base_normalized_identity_uq" ON "base" (lower(btrim(regexp_replace("base_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "license_type_normalized_identity_uq" ON "license_type" (lower(btrim(regexp_replace("license_type_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "training_type_normalized_identity_uq" ON "training_type" (lower(btrim(regexp_replace("training_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "training_provider_normalized_identity_uq" ON "training_provider" (lower(btrim(regexp_replace("provider_name", '[[:space:]]+', ' ', 'g'))));
CREATE UNIQUE INDEX "reference_option_inventory_unit_alias_uq" ON "reference_option" ((CASE WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('pc', 'pcs', 'piece', 'pieces') THEN 'pcs'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('l', 'liter', 'liters', 'litre', 'litres') THEN 'liter'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('box', 'boxes') THEN 'box'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('set', 'sets') THEN 'set'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('kit', 'kits') THEN 'kit'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('roll', 'rolls') THEN 'roll'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('kg', 'kilogram', 'kilograms') THEN 'kg'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('g', 'gram', 'grams') THEN 'g'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres') THEN 'ml'
ELSE lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) END)) WHERE "catalog" = 'inventory_units';
UPDATE "reference_option" SET "normalized" = CASE WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('pc', 'pcs', 'piece', 'pieces') THEN 'pcs'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('l', 'liter', 'liters', 'litre', 'litres') THEN 'liter'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('box', 'boxes') THEN 'box'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('set', 'sets') THEN 'set'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('kit', 'kits') THEN 'kit'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('roll', 'rolls') THEN 'roll'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('kg', 'kilogram', 'kilograms') THEN 'kg'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('g', 'gram', 'grams') THEN 'g'
WHEN lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) IN ('ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres') THEN 'ml'
ELSE lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))) END WHERE "catalog" = 'inventory_units';
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'inventory_categories', btrim(regexp_replace("category", '[[:space:]]+', ' ', 'g')), lower(btrim(regexp_replace("category", '[[:space:]]+', ' ', 'g')))
FROM "part" WHERE "category" IS NOT NULL AND btrim(regexp_replace("category", '[[:space:]]+', ' ', 'g')) <> ''
ORDER BY "category"
ON CONFLICT DO NOTHING;
-- Include units recorded since the first reference migration. Existing approved spelling wins.
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'inventory_units', btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g')), CASE WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('pc', 'pcs', 'piece', 'pieces') THEN 'pcs'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('l', 'liter', 'liters', 'litre', 'litres') THEN 'liter'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('box', 'boxes') THEN 'box'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('set', 'sets') THEN 'set'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('kit', 'kits') THEN 'kit'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('roll', 'rolls') THEN 'roll'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('kg', 'kilogram', 'kilograms') THEN 'kg'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('g', 'gram', 'grams') THEN 'g'
WHEN lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) IN ('ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres') THEN 'ml'
ELSE lower(btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g'))) END
FROM "part" WHERE btrim(regexp_replace("unit_of_measure", '[[:space:]]+', ' ', 'g')) <> ''
ORDER BY "unit_of_measure"
ON CONFLICT DO NOTHING;
COMMIT;
