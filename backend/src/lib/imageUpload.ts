import multer from "multer";
import path from "path";
import fs from "fs";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { HttpError } from "./httpError.js";

// Images live apart from uploaded documents:
//   uploads/images/aircraft   aircraft photos
//   uploads/images/profile    personnel photos (reserved)
//   uploads/images/parts      inventory part photos (reserved)
const PROJECT_ROOT = path.resolve(__dirname, "../../../");
export const IMAGE_ROOT = path.resolve(PROJECT_ROOT, "uploads/images");

export type ImageKind = "aircraft" | "profile" | "parts";

export const IMAGE_KINDS: readonly ImageKind[] = [
    "aircraft",
    "profile",
    "parts",
];

export const IMAGE_MIME_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
] as const;

const EXTENSIONS: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

// Signs the URLs used by <img> tags.
const IMAGE_TOKEN_SECRET = `image:${env.jwtSecret}`;
const IMAGE_TOKEN_TTL = "7d";

export const IMAGE_TYPE_MESSAGE =
    "File type not allowed. Allowed: JPG, PNG, WEBP, GIF";

function kindDir(kind: ImageKind): string {
    const dir = path.resolve(IMAGE_ROOT, kind);
    if (!dir.startsWith(IMAGE_ROOT + path.sep)) {
        throw new HttpError(400, "Invalid image category");
    }
    return dir;
}

for (const kind of IMAGE_KINDS) {
    const dir = kindDir(kind);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Multer instance for one image in the field named "photo".
export function imageUpload(kind: ImageKind) {
    const destination = kindDir(kind);
    return multer({
        storage: multer.diskStorage({
            destination: (_req, _file, cb) => cb(null, destination),
            filename: (_req, file, cb) => {
                const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
                const ext =
                    EXTENSIONS[file.mimetype] ??
                    path.extname(file.originalname).toLowerCase();
                cb(null, `${uniqueSuffix}${ext}`);
            },
        }),
        fileFilter: (_req, file, cb) => {
            if (
                (IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype)
            ) {
                cb(null, true);
            } else {
                cb(new HttpError(400, IMAGE_TYPE_MESSAGE));
            }
        },
        limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
    });
}

// Public URL for a stored image, served by the owning module's route.
// Photos are shown with <img>, which cannot send the Authorization header, so
// the URL carries a short-lived signed token instead of the session token.
export function getImageUrl(kind: ImageKind, filename: string): string {
    const token = jwt.sign(
        { purpose: "image", kind, filename },
        IMAGE_TOKEN_SECRET,
        { expiresIn: IMAGE_TOKEN_TTL },
    );
    return `/api/${kind}/photos/file/${encodeURIComponent(filename)}?token=${encodeURIComponent(token)}`;
}

export function verifyImageToken(
    token: unknown,
    kind: ImageKind,
    filename: string,
): boolean {
    if (typeof token !== "string") return false;
    try {
        const payload = jwt.verify(token, IMAGE_TOKEN_SECRET);
        return (
            typeof payload === "object" &&
            payload !== null &&
            payload.purpose === "image" &&
            payload.kind === kind &&
            payload.filename === filename
        );
    } catch {
        return false;
    }
}

export function resolveImagePath(kind: ImageKind, filename: string): string {
    const dir = kindDir(kind);
    const filePath = path.resolve(dir, filename);
    if (!filePath.startsWith(dir + path.sep)) {
        throw new HttpError(403, "Invalid file path");
    }
    return filePath;
}

export function deleteImage(kind: ImageKind, filename: string): void {
    try {
        const filePath = resolveImagePath(kind, filename);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
        // A malformed or already missing file must never block the record change.
    }
}

// Extract the stored filename from a URL produced by getImageUrl.
export function imageFilenameFromUrl(
    kind: ImageKind,
    url: string | null | undefined,
): string | null {
    if (url && !url.includes("/") && !url.includes("\\")) return url;
    const prefix = `/api/${kind}/photos/file/`;
    if (!url?.startsWith(prefix)) return null;
    const filename = url.slice(prefix.length).split("?", 1)[0];
    if (!filename || /[\\/]/.test(filename)) return null;
    try {
        return decodeURIComponent(filename);
    } catch {
        return null;
    }
}

// Remove an uploaded temp file when the request fails after multer stored it.
export function discardUploadedImage(file: Express.Multer.File | undefined) {
    if (!file) return;
    try {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    } catch {
        // Best effort cleanup.
    }
}
