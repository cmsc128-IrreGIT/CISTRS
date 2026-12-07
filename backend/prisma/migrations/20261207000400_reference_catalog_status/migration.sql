-- Reversible reference lifecycle; never delete or rewrite operational records.
BEGIN;
ALTER TABLE "flight_type" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "flight_status" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "delay_category" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "personnel_category" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "aircraft_type" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "inventory_location" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "supplier" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "manufacturer" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "license_type" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "training_type" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "training_provider" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "reference_option" ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT true;

-- Every new/changed foreign-key assignment must reference an enabled row.
-- The existing FK handles missing rows. FOR SHARE conflicts with a status update,
-- including a concurrent update of a non-key field.
CREATE FUNCTION cistrs_guard_active_reference() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    next_id text;
    previous_id text;
    active_value boolean;
BEGIN
    next_id := to_jsonb(NEW)->>TG_ARGV[0];
    IF TG_OP = 'UPDATE' THEN
        previous_id := to_jsonb(OLD)->>TG_ARGV[0];
        IF next_id IS NOT DISTINCT FROM previous_id THEN RETURN NEW; END IF;
    END IF;
    IF next_id IS NULL THEN RETURN NEW; END IF;
    IF TG_ARGV[1] = 'base' THEN
        SELECT (base_status = 'Active') INTO active_value
        FROM "base" WHERE "base_UUID" = next_id::uuid FOR SHARE;
    ELSE
        EXECUTE format('SELECT is_active FROM %I WHERE %I = $1::uuid FOR SHARE', TG_ARGV[1], TG_ARGV[2])
          INTO active_value USING next_id;
    END IF;
    IF active_value IS FALSE THEN
        RAISE EXCEPTION 'CISTRS_REFERENCE_DISABLED: % is disabled', TG_ARGV[0] USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "cistrs_active_aircraft_type_UUID" BEFORE INSERT OR UPDATE OF "aircraft_type_UUID" ON "aircraft"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('aircraft_type_UUID', 'aircraft_type', 'aircraft_type_UUID');
CREATE TRIGGER "cistrs_active_base_UUID" BEFORE INSERT OR UPDATE OF "base_UUID" ON "employee"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('base_UUID', 'base', 'base_UUID');
CREATE TRIGGER "cistrs_active_personnel_category_UUID" BEFORE INSERT OR UPDATE OF "personnel_category_UUID" ON "employee"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('personnel_category_UUID', 'personnel_category', 'personnel_category_UUID');
CREATE TRIGGER "cistrs_active_flight_type_UUID" BEFORE INSERT OR UPDATE OF "flight_type_UUID" ON "flight_sector"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('flight_type_UUID', 'flight_type', 'flight_type_UUID');
CREATE TRIGGER "cistrs_active_flight_status_UUID" BEFORE INSERT OR UPDATE OF "flight_status_UUID" ON "flight_sector"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('flight_status_UUID', 'flight_status', 'flight_status_UUID');
CREATE TRIGGER "cistrs_active_delay_category_UUID" BEFORE INSERT OR UPDATE OF "delay_category_UUID" ON "flight_sector"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('delay_category_UUID', 'delay_category', 'delay_category_UUID');
CREATE TRIGGER "cistrs_active_license_type_UUID" BEFORE INSERT OR UPDATE OF "license_type_UUID" ON "employee_license"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('license_type_UUID', 'license_type', 'license_type_UUID');
CREATE TRIGGER "cistrs_active_training_type_UUID" BEFORE INSERT OR UPDATE OF "training_type_UUID" ON "training_record"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('training_type_UUID', 'training_type', 'training_type_UUID');
CREATE TRIGGER "cistrs_active_training_provider_UUID" BEFORE INSERT OR UPDATE OF "training_provider_UUID" ON "training_record"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('training_provider_UUID', 'training_provider', 'training_provider_UUID');
CREATE TRIGGER "cistrs_active_supplier_UUID" BEFORE INSERT OR UPDATE OF "supplier_UUID" ON "part_supplier"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('supplier_UUID', 'supplier', 'organization_UUID');
CREATE TRIGGER "cistrs_active_manufacturer_UUID" BEFORE INSERT OR UPDATE OF "manufacturer_UUID" ON "part_manufacturer"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('manufacturer_UUID', 'manufacturer', 'organization_UUID');
CREATE TRIGGER "cistrs_active_supplier_UUID" BEFORE INSERT OR UPDATE OF "supplier_UUID" ON "inventory_transaction"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('supplier_UUID', 'supplier', 'organization_UUID');
CREATE TRIGGER "cistrs_active_location_UUID" BEFORE INSERT OR UPDATE OF "location_UUID" ON "inventory_restock_request"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference('location_UUID', 'inventory_location', 'location_UUID');

-- A disabled location cannot be given new stock, even through a concurrent
-- receive/return/correction or an existing zero-quantity inventory_status row.
CREATE FUNCTION cistrs_guard_active_stock_location() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE active_value boolean;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW."location_UUID" = OLD."location_UUID" AND NEW.current_quantity <= OLD.current_quantity THEN
            RETURN NEW;
        END IF;
    END IF;
    SELECT is_active INTO active_value FROM inventory_location
    WHERE "location_UUID" = NEW."location_UUID" FOR SHARE;
    IF active_value IS FALSE THEN
        RAISE EXCEPTION 'CISTRS_REFERENCE_DISABLED: location is disabled' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cistrs_active_stock_location BEFORE INSERT OR UPDATE OF "location_UUID", current_quantity ON inventory_status
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_stock_location();

-- Reuse the exact approved unit normalization from the previous migration.
CREATE FUNCTION cistrs_reference_key(value text, catalog_name text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN catalog_name <> 'inventory_units' THEN key ELSE CASE
        WHEN key IN ('pc','pcs','piece','pieces') THEN 'pcs'
        WHEN key IN ('l','liter','liters','litre','litres') THEN 'liter'
        WHEN key IN ('box','boxes') THEN 'box'
        WHEN key IN ('set','sets') THEN 'set'
        WHEN key IN ('kit','kits') THEN 'kit'
        WHEN key IN ('roll','rolls') THEN 'roll'
        WHEN key IN ('kg','kilogram','kilograms') THEN 'kg'
        WHEN key IN ('g','gram','grams') THEN 'g'
        WHEN key IN ('ml','milliliter','milliliters','millilitre','millilitres') THEN 'ml'
        ELSE key END END
    FROM (SELECT lower(btrim(regexp_replace(value, '[[:space:]]+', ' ', 'g'))) AS key) AS normalized_value;
$$;

-- Older text-backed fields may contain historical/custom values. Preserve those
-- unchanged and reject any new use of a known disabled catalog value. Inventory
-- already requires approved values in the application service.
CREATE FUNCTION cistrs_guard_active_reference_text() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE next_key text; previous_key text; active_value boolean;
BEGIN
    next_key := cistrs_reference_key(to_jsonb(NEW)->>TG_ARGV[0], TG_ARGV[1]);
    IF TG_OP = 'UPDATE' THEN
        previous_key := cistrs_reference_key(to_jsonb(OLD)->>TG_ARGV[0], TG_ARGV[1]);
        IF next_key IS NOT DISTINCT FROM previous_key THEN RETURN NEW; END IF;
    END IF;
    IF next_key IS NULL OR next_key = '' THEN RETURN NEW; END IF;
    SELECT is_active INTO active_value FROM reference_option
    WHERE catalog = TG_ARGV[1] AND normalized = next_key FOR SHARE;
    IF active_value IS FALSE THEN
        RAISE EXCEPTION 'CISTRS_REFERENCE_DISABLED: % is disabled', TG_ARGV[0] USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "cistrs_active_unit_of_measure" BEFORE INSERT OR UPDATE OF "unit_of_measure" ON "part"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference_text('unit_of_measure', 'inventory_units');
CREATE TRIGGER "cistrs_active_category" BEFORE INSERT OR UPDATE OF "category" ON "part"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference_text('category', 'inventory_categories');
CREATE TRIGGER "cistrs_active_department" BEFORE INSERT OR UPDATE OF "department" ON "employee"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference_text('department', 'departments');
CREATE TRIGGER "cistrs_active_document_type" BEFORE INSERT OR UPDATE OF "document_type" ON "aircraft_document"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference_text('document_type', 'aircraft_document_types');
CREATE TRIGGER "cistrs_active_ad_category" BEFORE INSERT OR UPDATE OF "ad_category" ON "ad_record"
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_active_reference_text('ad_category', 'ad_categories');

-- A previously closed request cannot be moved back to Pending at a disabled location.
CREATE FUNCTION cistrs_guard_pending_request_location() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE active_value boolean;
BEGIN
    IF NEW.status = 'PENDING' AND OLD.status IS DISTINCT FROM NEW.status THEN
        SELECT is_active INTO active_value FROM inventory_location
        WHERE "location_UUID" = NEW."location_UUID" FOR SHARE;
        IF active_value IS FALSE THEN
            RAISE EXCEPTION 'CISTRS_REFERENCE_DISABLED: location is disabled' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cistrs_active_pending_location BEFORE UPDATE OF status ON inventory_restock_request
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_pending_request_location();

CREATE FUNCTION cistrs_guard_location_retirement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.is_active AND NOT NEW.is_active THEN
        IF EXISTS (SELECT 1 FROM inventory_status WHERE "location_UUID" = OLD."location_UUID" AND current_quantity <> 0)
           OR EXISTS (SELECT 1 FROM inventory_restock_request WHERE "location_UUID" = OLD."location_UUID" AND status = 'PENDING') THEN
            RAISE EXCEPTION 'CISTRS_LOCATION_IN_USE: Location still has stock or pending requests' USING ERRCODE = '23514';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cistrs_location_retirement BEFORE UPDATE OF is_active ON inventory_location
FOR EACH ROW EXECUTE FUNCTION cistrs_guard_location_retirement();
COMMIT;
