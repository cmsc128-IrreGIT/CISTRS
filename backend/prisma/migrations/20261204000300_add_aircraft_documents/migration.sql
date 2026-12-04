-- CreateTable
CREATE TABLE "aircraft_document" (
    "document_UUID" UUID NOT NULL,
    "aircraft_UUID" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "reference" TEXT,
    "date_issued" DATE,
    "original_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "file_data" BYTEA NOT NULL,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "aircraft_document_pkey" PRIMARY KEY ("document_UUID")
);

-- CreateIndex
CREATE INDEX "aircraft_document_aircraft_UUID_created_at_idx"
ON "aircraft_document"("aircraft_UUID", "created_at");

-- AddForeignKey
ALTER TABLE "aircraft_document"
ADD CONSTRAINT "aircraft_document_aircraft_UUID_fkey"
FOREIGN KEY ("aircraft_UUID")
REFERENCES "aircraft"("aircraft_UUID")
ON DELETE RESTRICT ON UPDATE CASCADE;