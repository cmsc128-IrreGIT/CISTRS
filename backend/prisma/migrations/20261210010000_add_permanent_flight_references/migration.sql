-- CISTRS: permanent flight references v1
-- One immutable, non-recycled public reference per flight sector.
-- Existing UUIDs, relationships and operational values are unchanged.
BEGIN;
LOCK TABLE "flight_sector" IN ACCESS EXCLUSIVE MODE;

CREATE TABLE "flight_reference_counter" (
    "route_prefix" TEXT NOT NULL,
    "last_number" BIGINT NOT NULL,
    CONSTRAINT "flight_reference_counter_pkey" PRIMARY KEY ("route_prefix"),
    CONSTRAINT "flight_reference_counter_positive" CHECK ("last_number" > 0)
);

-- ASCII URL-safe label. Normalization collisions share the same counter.
CREATE FUNCTION cistrs_flight_reference_prefix(input_route TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT COALESCE(NULLIF(btrim(left(btrim(regexp_replace(
        upper(input_route COLLATE "C"), '[^A-Z0-9]+', '-', 'g'), '-'), 32), '-'), ''), 'FLIGHT');
$$;

CREATE FUNCTION cistrs_format_flight_reference(prefix TEXT, number BIGINT)
RETURNS TEXT LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT prefix || '-' || lpad(number::TEXT, greatest(3, length(number::TEXT)), '0');
$$;

ALTER TABLE "flight_sector" ADD COLUMN "flight_reference" TEXT;

-- Assign old records once, chronologically within each normalized route.
-- UUID is the deterministic tie-breaker; never renumber after this migration.
WITH ranked AS (
    SELECT "sector_UUID", cistrs_flight_reference_prefix("route") AS prefix,
           row_number() OVER (
               PARTITION BY cistrs_flight_reference_prefix("route")
               ORDER BY "flight_date", "created_at", "sector_UUID"
           ) AS number
    FROM "flight_sector"
)
UPDATE "flight_sector" AS sector
SET "flight_reference" = cistrs_format_flight_reference(ranked.prefix, ranked.number)
FROM ranked WHERE sector."sector_UUID" = ranked."sector_UUID";

INSERT INTO "flight_reference_counter" ("route_prefix", "last_number")
SELECT cistrs_flight_reference_prefix("route"), count(*)
FROM "flight_sector" GROUP BY cistrs_flight_reference_prefix("route");

ALTER TABLE "flight_sector"
    ALTER COLUMN "flight_reference" SET NOT NULL,
    ALTER COLUMN "flight_reference" SET DEFAULT '',
    ADD CONSTRAINT "flight_sector_reference_format" CHECK (
        "flight_reference" ~ '^[A-Z0-9]+(-[A-Z0-9]+)*-[0-9]{3,}$'
    );
CREATE UNIQUE INDEX "flight_sector_flight_reference_key" ON "flight_sector"("flight_reference");

-- The database assigns references even for imports or direct Prisma inserts.
-- The row lock from ON CONFLICT serializes simultaneous inserts per prefix.
-- Deleting sectors never touches these high-water marks.
CREATE FUNCTION cistrs_assign_flight_reference()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    prefix TEXT := cistrs_flight_reference_prefix(NEW."route");
    number BIGINT;
BEGIN
    INSERT INTO "flight_reference_counter" ("route_prefix", "last_number")
    VALUES (prefix, 1)
    ON CONFLICT ("route_prefix") DO UPDATE
        SET "last_number" = "flight_reference_counter"."last_number" + 1
    RETURNING "last_number" INTO number;
    NEW."flight_reference" := cistrs_format_flight_reference(prefix, number);
    RETURN NEW;
END;
$$;
CREATE TRIGGER "flight_sector_assign_reference"
BEFORE INSERT ON "flight_sector"
FOR EACH ROW EXECUTE FUNCTION cistrs_assign_flight_reference();

CREATE FUNCTION cistrs_preserve_flight_reference()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW."flight_reference" IS DISTINCT FROM OLD."flight_reference" THEN
        RAISE EXCEPTION 'Flight reference is immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "flight_sector_preserve_reference"
BEFORE UPDATE OF "flight_reference" ON "flight_sector"
FOR EACH ROW EXECUTE FUNCTION cistrs_preserve_flight_reference();
COMMIT;
