-- Merge catalog values without reactivating disabled reference options or rewriting employees.
INSERT INTO "reference_option" ("id", "catalog", "name", "normalized")
SELECT gen_random_uuid(), 'departments', "department_name", "normalized_name"
FROM "department"
ON CONFLICT ("catalog", "normalized") DO NOTHING;

INSERT INTO "department" ("department_UUID", "department_name", "normalized_name")
SELECT gen_random_uuid(), "name", "normalized"
FROM "reference_option" WHERE "catalog" = 'departments'
ON CONFLICT ("normalized_name") DO NOTHING;

-- Keep the incoming table compatible with existing personnel tooling. ReferenceOption
-- is authoritative for selection and enabled status. A disable never removes history.
CREATE FUNCTION cistrs_mirror_department_option() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.catalog = 'departments' THEN
        INSERT INTO "department" ("department_UUID", "department_name", "normalized_name")
        VALUES (gen_random_uuid(), NEW.name, NEW.normalized)
        ON CONFLICT ("normalized_name") DO NOTHING;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cistrs_mirror_department_option_insert
AFTER INSERT ON "reference_option"
FOR EACH ROW EXECUTE FUNCTION cistrs_mirror_department_option();
