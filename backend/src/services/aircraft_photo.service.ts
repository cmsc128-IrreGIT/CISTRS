import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import {
    assertImageFile,
    deleteImage,
    discardUploadedImage,
    getImageUrl,
    imageFilenameFromUrl,
} from "../lib/imageUpload.js";
import { prisma } from "../lib/prisma.js";

// =============================================================================
// Aircraft photos
//   One photo per aircraft (aircraft_photo.aircraft_UUID is unique).
//   Files are stored in uploads/images/aircraft and served from
//   GET /api/aircraft/photos/file/:filename.
//
//   GET    /api/aircraft/:aircraft_UUID/photo     the photo (404 when none)
//   PUT    /api/aircraft/:aircraft_UUID/photo     upload or replace (multipart "photo")
//   DELETE /api/aircraft/:aircraft_UUID/photo     remove the photo
// =============================================================================

const photoSelect = {
    photo_UUID: true,
    aircraft_UUID: true,
    file_path: true,
    mime_type: true,
    original_name: true,
    size_bytes: true,
    created_at: true,
    updated_at: true,
} satisfies Prisma.AircraftPhotoSelect;

type AircraftPhotoRow = Prisma.AircraftPhotoGetPayload<{
    select: typeof photoSelect;
}>;

export function toPhotoResponse(photo: AircraftPhotoRow) {
    const filename = imageFilenameFromUrl("aircraft", photo.file_path);
    return {
        photo_UUID: photo.photo_UUID,
        aircraft_UUID: photo.aircraft_UUID,
        file_path: photo.file_path,
        url: filename ? getImageUrl("aircraft", filename) : null,
        mime_type: photo.mime_type,
        original_name: photo.original_name,
        size_bytes: photo.size_bytes,
        created_at: photo.created_at,
        updated_at: photo.updated_at,
    };
}

// The URL stored on the row is what the API returns.
export function photoUrlOf(photo: Pick<AircraftPhotoRow, "file_path">) {
    const filename = imageFilenameFromUrl("aircraft", photo.file_path);
    return filename ? getImageUrl("aircraft", filename) : null;
}

async function findAircraftOr404(aircraft_UUID: string) {
    const aircraft = await prisma.aircraft.findUnique({
        where: { aircraft_UUID },
        select: { aircraft_UUID: true },
    });
    if (!aircraft) throw new HttpError(404, "Aircraft not found");
}

export async function getAircraftPhoto(aircraft_UUID: string) {
    await findAircraftOr404(aircraft_UUID);
    const photo = await prisma.aircraftPhoto.findUnique({
        where: { aircraft_UUID },
        select: photoSelect,
    });
    if (!photo) throw new HttpError(404, "No photo for this aircraft");
    return toPhotoResponse(photo);
}

export async function listAircraftPhotoUrls() {
    const photos = await prisma.aircraftPhoto.findMany({
        select: { aircraft_UUID: true, file_path: true },
    });
    return new Map(photos.map((row) => [row.aircraft_UUID, row.file_path]));
}

// Upload or replace the aircraft's photo in one step.
export async function saveAircraftPhoto(
    aircraft_UUID: string,
    file: Express.Multer.File | undefined,
    uploaded_by?: string,
) {
    try {
        assertImageFile(file);
        await findAircraftOr404(aircraft_UUID);
        const stored = file!;
        const file_path = stored.filename;

        const existing = await prisma.aircraftPhoto.findUnique({
            where: { aircraft_UUID },
            select: { file_path: true },
        });

        const photo = await prisma.aircraftPhoto.upsert({
            where: { aircraft_UUID },
            create: {
                aircraft_UUID,
                file_path,
                mime_type: stored.mimetype,
                original_name: stored.originalname,
                size_bytes: stored.size,
                uploaded_by: uploaded_by ?? null,
            },
            update: {
                file_path,
                mime_type: stored.mimetype,
                original_name: stored.originalname,
                size_bytes: stored.size,
                uploaded_by: uploaded_by ?? null,
            },
            select: photoSelect,
        });

        if (existing) {
            const previous = imageFilenameFromUrl(
                "aircraft",
                existing.file_path,
            );
            if (previous) deleteImage("aircraft", previous);
        }
        return toPhotoResponse(photo);
    } catch (error) {
        discardUploadedImage(file);
        throw error;
    }
}

export async function deleteAircraftPhoto(aircraft_UUID: string) {
    await findAircraftOr404(aircraft_UUID);
    const existing = await prisma.aircraftPhoto.findUnique({
        where: { aircraft_UUID },
        select: { file_path: true },
    });
    if (!existing) throw new HttpError(404, "No photo for this aircraft");

    await prisma.aircraftPhoto.delete({ where: { aircraft_UUID } });
    const filename = imageFilenameFromUrl("aircraft", existing.file_path);
    if (filename) deleteImage("aircraft", filename);
    return { deleted: true };
}

// Used by aircraft creation: validate and attach a photo after the aircraft row exists.
export async function attachAircraftPhoto(
    aircraft_UUID: string,
    file: Express.Multer.File | undefined,
    uploaded_by?: string,
) {
    if (!file) return null;
    assertImageFile(file);
    return saveAircraftPhoto(aircraft_UUID, file, uploaded_by);
}
