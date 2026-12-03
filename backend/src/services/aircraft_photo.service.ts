import type { Prisma } from "../generated/prisma/client.js";
import fs from "fs";
import { HttpError } from "../lib/httpError.js";
import {
    IMAGE_TYPE_MESSAGE,
    IMAGE_MIME_TYPES,
    MAX_IMAGE_BYTES,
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

// Validates the multipart upload before touching the database. The file was
// already rejected by multer's file filter when its type is not an image.
export function assertPhotoFile(file: Express.Multer.File | undefined) {
    if (!file) {
        throw new HttpError(400, "Choose an image to upload");
    }
    if (file.size > MAX_IMAGE_BYTES) {
        throw new HttpError(
            400,
            "The image is too large. Choose an image of 5 MB or less.",
        );
    }
    if (!(IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
        throw new HttpError(400, IMAGE_TYPE_MESSAGE);
    }
    const header = Buffer.alloc(12);
    const descriptor = fs.openSync(file.path, "r");
    try {
        fs.readSync(descriptor, header, 0, header.length, 0);
    } finally {
        fs.closeSync(descriptor);
    }

    const isPng = header
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isJpeg =
        header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isGif =
        header.toString("ascii", 0, 6) === "GIF87a" ||
        header.toString("ascii", 0, 6) === "GIF89a";
    const isWebp =
        header.toString("ascii", 0, 4) === "RIFF" &&
        header.toString("ascii", 8, 12) === "WEBP";
    const contentMatchesType =
        (file.mimetype === "image/png" && isPng) ||
        (file.mimetype === "image/jpeg" && isJpeg) ||
        (file.mimetype === "image/gif" && isGif) ||
        (file.mimetype === "image/webp" && isWebp);
    if (!contentMatchesType) {
        throw new HttpError(
            400,
            "The file contents do not match the selected image type.",
        );
    }
}

// Upload or replace the aircraft's photo in one step.
export async function saveAircraftPhoto(
    aircraft_UUID: string,
    file: Express.Multer.File | undefined,
    uploaded_by?: string,
) {
    try {
        assertPhotoFile(file);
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
    assertPhotoFile(file);
    return saveAircraftPhoto(aircraft_UUID, file, uploaded_by);
}
