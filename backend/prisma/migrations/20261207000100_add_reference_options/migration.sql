CREATE TABLE "reference_option" (
    "id" UUID NOT NULL,
    "catalog" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reference_option_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "reference_option_catalog_normalized_key" ON "reference_option"("catalog", "normalized");
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'inventory_units', trim("unit_of_measure"), lower(trim("unit_of_measure"))
FROM "part" WHERE trim("unit_of_measure") <> ''
ORDER BY "unit_of_measure"
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'departments', trim("department"), lower(trim("department"))
FROM "employee" WHERE trim("department") <> ''
ORDER BY "department"
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'aircraft_document_types', trim("document_type"), lower(trim("document_type"))
FROM "aircraft_document" WHERE trim("document_type") <> ''
ORDER BY "document_type"
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'ad_categories', trim("ad_category"), lower(trim("ad_category"))
FROM "ad_record" WHERE trim("ad_category") <> ''
ORDER BY "ad_category"
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized") VALUES
(gen_random_uuid(), 'inventory_units', 'pcs', lower('pcs')),
(gen_random_uuid(), 'inventory_units', 'set', lower('set')),
(gen_random_uuid(), 'inventory_units', 'box', lower('box')),
(gen_random_uuid(), 'inventory_units', 'kit', lower('kit')),
(gen_random_uuid(), 'inventory_units', 'liter', lower('liter'))
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized") VALUES
(gen_random_uuid(), 'departments', 'Pilot', lower('Pilot')),
(gen_random_uuid(), 'departments', 'Operations Personnel', lower('Operations Personnel')),
(gen_random_uuid(), 'departments', 'Aircraft Maintenance Technician', lower('Aircraft Maintenance Technician')),
(gen_random_uuid(), 'departments', 'Quality / Safety Personnel', lower('Quality / Safety Personnel')),
(gen_random_uuid(), 'departments', 'Inventory Personnel', lower('Inventory Personnel'))
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized") VALUES
(gen_random_uuid(), 'maintenance_work_types', 'Routine inspection', lower('Routine inspection')),
(gen_random_uuid(), 'maintenance_work_types', 'Scheduled maintenance', lower('Scheduled maintenance')),
(gen_random_uuid(), 'maintenance_work_types', 'Corrective maintenance', lower('Corrective maintenance')),
(gen_random_uuid(), 'maintenance_work_types', 'Other', lower('Other'))
ON CONFLICT ("catalog", "normalized") DO NOTHING;
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized") VALUES
(gen_random_uuid(), 'aircraft_document_types', 'Certificate of Registration', lower('Certificate of Registration')),
(gen_random_uuid(), 'aircraft_document_types', 'Certificate of Airworthiness', lower('Certificate of Airworthiness')),
(gen_random_uuid(), 'aircraft_document_types', 'Maintenance record', lower('Maintenance record')),
(gen_random_uuid(), 'aircraft_document_types', 'Insurance certificate', lower('Insurance certificate')),
(gen_random_uuid(), 'aircraft_document_types', 'Other', lower('Other'))
ON CONFLICT ("catalog", "normalized") DO NOTHING;
