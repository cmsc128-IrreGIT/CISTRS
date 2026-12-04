-- CreateEnum
CREATE TYPE "aircraft_compliance_requirement" AS ENUM ('Registration', 'Airworthiness');

-- CreateTable
CREATE TABLE "aircraft_compliance_record" (
    "compliance_UUID" UUID NOT NULL,
    "aircraft_UUID" UUID NOT NULL,
    "requirement" "aircraft_compliance_requirement" NOT NULL,
    "date_issued" DATE NOT NULL,
    "expiry_date" DATE,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aircraft_compliance_record_pkey" PRIMARY KEY ("compliance_UUID")
);

-- CreateIndex
CREATE INDEX "aircraft_compliance_record_expiry_date_idx" ON "aircraft_compliance_record"("expiry_date");

-- CreateIndex
CREATE UNIQUE INDEX "aircraft_compliance_record_aircraft_UUID_requirement_key" ON "aircraft_compliance_record"("aircraft_UUID", "requirement");

-- AddForeignKey
ALTER TABLE "aircraft_compliance_record" ADD CONSTRAINT "aircraft_compliance_record_aircraft_UUID_fkey" FOREIGN KEY ("aircraft_UUID") REFERENCES "aircraft"("aircraft_UUID") ON DELETE RESTRICT ON UPDATE CASCADE;
