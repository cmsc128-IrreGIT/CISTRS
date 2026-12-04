-- CreateTable
CREATE TABLE "aircraft_photo" (
    "photo_UUID" UUID NOT NULL,
    "aircraft_UUID" UUID NOT NULL,
    "file_path" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aircraft_photo_pkey" PRIMARY KEY ("photo_UUID")
);

-- CreateIndex
CREATE UNIQUE INDEX "aircraft_photo_aircraft_UUID_key" ON "aircraft_photo"("aircraft_UUID");

-- AddForeignKey
ALTER TABLE "aircraft_photo" ADD CONSTRAINT "aircraft_photo_aircraft_UUID_fkey" FOREIGN KEY ("aircraft_UUID") REFERENCES "aircraft"("aircraft_UUID") ON DELETE CASCADE ON UPDATE CASCADE;
