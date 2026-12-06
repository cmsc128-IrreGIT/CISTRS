-- Add a persistent catalog without rewriting existing employee assignments.
CREATE TABLE "department" (
    "department_UUID" UUID NOT NULL,
    "department_name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    CONSTRAINT "department_pkey" PRIMARY KEY ("department_UUID")
);
CREATE UNIQUE INDEX "department_normalized_name_key" ON "department"("normalized_name");

-- Standard suggestions; keep legacy values as recorded for existing employees.
INSERT INTO "department" ("department_UUID", "department_name", "normalized_name")
SELECT gen_random_uuid(), name, lower(name)
FROM (VALUES ('Executive Management'), ('Flight Operations'), ('Inventory'),
             ('Maintenance'), ('Operations'), ('Quality and Safety')) AS names(name)
ON CONFLICT ("normalized_name") DO NOTHING;

WITH cleaned AS (
    SELECT btrim(regexp_replace("department", '[[:space:]]+', ' ', 'g')) AS name
    FROM "employee"
), unique_names AS (
    SELECT lower(name) AS key, min(name) AS name
    FROM cleaned WHERE name <> '' GROUP BY lower(name)
)
INSERT INTO "department" ("department_UUID", "department_name", "normalized_name")
SELECT gen_random_uuid(), name, key FROM unique_names
ON CONFLICT ("normalized_name") DO NOTHING;
