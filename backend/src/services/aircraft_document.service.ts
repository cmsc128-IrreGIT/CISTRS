import { assertReferenceOptionEnabled } from "./reference_options.service.js";
import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "../lib/httpError.js";
import { prisma } from "../lib/prisma.js";
import { recordAuditEvent, type AuditActor } from "./audit.service.js";

export const MAX_AIRCRAFT_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const AIRCRAFT_DOCUMENT_MIME_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
] as const;
export const AIRCRAFT_DOCUMENT_TYPE_MESSAGE =
    "File type not allowed. Allowed: PDF, JPG, PNG.";

const issued_date = z
    .string()
    .trim()
    .refine((value) => {
        if (!value) return true;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const date = new Date(`${value}T00:00:00.000Z`);
        return (
            Number.isFinite(date.getTime()) &&
            date.toISOString().slice(0, 10) === value
        );
    }, "Enter a valid date (YYYY-MM-DD)")
    .transform((value) => (value ? new Date(`${value}T00:00:00.000Z`) : null))
    .nullable()
    .optional();

export const createAircraftDocumentSchema = z
    .object({
        name: z.string().trim().min(1).max(200),
        document_type: z.string().trim().min(1).max(120),
        reference: z
            .string()
            .trim()
            .max(120)
            .transform((value) => value || null)
            .nullable()
            .optional(),
        date_issued: issued_date,
    })
    .strict();

export const updateAircraftDocumentSchema =
    createAircraftDocumentSchema.partial();

type CreateInput = z.infer<typeof createAircraftDocumentSchema>;
type UpdateInput = z.infer<typeof updateAircraftDocumentSchema>;

// Never include file_data in list or metadata responses.
const documentSelect = {
    document_UUID: true,
    aircraft_UUID: true,
    name: true,
    document_type: true,
    reference: true,
    date_issued: true,
    original_name: true,
    mime_type: true,
    size_bytes: true,
    uploaded_by: true,
    created_at: true,
    updated_at: true,
} satisfies Prisma.AircraftDocumentSelect;

type DocumentDb = Pick<
    Prisma.TransactionClient,
    "aircraft" | "aircraftDocument"
>;

async function findAircraftOr404(
    aircraft_UUID: string,
    db: DocumentDb = prisma,
) {
    const aircraft = await db.aircraft.findUnique({
        where: { aircraft_UUID },
        select: { aircraft_UUID: true, registration: true },
    });
    if (!aircraft) throw new HttpError(404, "Aircraft not found");
    return aircraft;
}

async function findDocumentOr404(
    aircraft_UUID: string,
    document_UUID: string,
    db: DocumentDb = prisma,
) {
    const record = await db.aircraftDocument.findFirst({
        where: { aircraft_UUID, document_UUID },
        select: documentSelect,
    });
    if (!record) throw new HttpError(404, "Aircraft document not found");
    return record;
}

function uploadedFile(
    file: Express.Multer.File | undefined,
    actor: AuditActor,
) {
    if (!file) throw new HttpError(400, "Choose a document to upload");
    if (file.size === 0 || file.size > MAX_AIRCRAFT_DOCUMENT_BYTES) {
        throw new HttpError(400, "Choose a non-empty file of 10 MB or less.");
    }
    if (
        !(AIRCRAFT_DOCUMENT_MIME_TYPES as readonly string[]).includes(
            file.mimetype,
        )
    ) {
        throw new HttpError(400, AIRCRAFT_DOCUMENT_TYPE_MESSAGE);
    }
    const bytes = file.buffer;
    const is_pdf = bytes.subarray(0, 5).toString("ascii") === "%PDF-";
    const is_jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const is_png = bytes
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const extension =
        file.mimetype === "application/pdf"
            ? "pdf"
            : file.mimetype === "image/png"
              ? "png"
              : "jpg";
    const matches =
        (file.mimetype === "application/pdf" && is_pdf) ||
        (file.mimetype === "image/jpeg" && is_jpg) ||
        (file.mimetype === "image/png" && is_png);
    if (!matches)
        throw new HttpError(
            400,
            "The file contents do not match the selected file type.",
        );
    // The original name is display metadata, never a storage path. Force a safe extension.
    const basename = file.originalname.split(/[\\/]/).pop() ?? "document";
    const stem =
        basename
            .replace(/\.[^.]*$/, "")
            .replace(/[^\p{L}\p{N} ._()-]/gu, "_")
            .trim()
            .slice(0, 180) || "document";
    return {
        original_name: `${stem}.${extension}`,
        mime_type: file.mimetype,
        size_bytes: file.size,
        file_data: new Uint8Array(bytes),
        uploaded_by: actor.emp_UUID,
    };
}

// Expose only aircraft-document audit activity, never document file data.
// Deleted documents have no row to join, so resolve their original registration
// from the existing audit summary. Aircraft registrations are unique and are not
// editable through the current aircraft API.
type RecentAircraftDocumentActivity = {
    audit_UUID: string;
    document_UUID: string;
    aircraft_UUID: string;
    registration: string;
    action: "CREATE" | "UPDATE" | "DELETE";
    actor_name: string;
    actor_username: string;
    changed_at: Date;
};

export async function listRecentAircraftDocumentActivity() {
    return prisma.$queryRaw<RecentAircraftDocumentActivity[]>`
        SELECT e."audit_UUID", e."record_id" AS "document_UUID",
               a."aircraft_UUID", a."registration", e."action"::text AS "action",
               e."actor_name", e."actor_username", e."created_at" AS "changed_at"
        FROM "audit_event" e
        LEFT JOIN "aircraft_document" d ON d."document_UUID"::text = e."record_id"
        JOIN "aircraft" a ON a."aircraft_UUID" = d."aircraft_UUID"
            OR (d."document_UUID" IS NULL AND a."registration" =
                split_part(split_part(e."summary", ' aircraft document for ', 2), ': ', 1))
        WHERE e."record_type" = 'AircraftDocument'
          AND e."action" IN ('CREATE', 'UPDATE', 'DELETE')
        ORDER BY e."created_at" DESC, e."audit_UUID" DESC
        LIMIT 20
    `;
}

export async function listAircraftDocuments(aircraft_UUID: string) {
    await findAircraftOr404(aircraft_UUID);
    return prisma.aircraftDocument.findMany({
        where: { aircraft_UUID },
        select: documentSelect,
        orderBy: [{ created_at: "desc" }, { document_UUID: "desc" }],
    });
}

export async function getAircraftDocument(
    aircraft_UUID: string,
    document_UUID: string,
) {
    return findDocumentOr404(aircraft_UUID, document_UUID);
}

export async function getAircraftDocumentFile(
    aircraft_UUID: string,
    document_UUID: string,
) {
    const record = await prisma.aircraftDocument.findFirst({
        where: { aircraft_UUID, document_UUID },
        select: { original_name: true, mime_type: true, file_data: true },
    });
    if (!record) throw new HttpError(404, "Aircraft document not found");
    return record;
}

export async function createAircraftDocument(
    aircraft_UUID: string,
    input: CreateInput,
    file: Express.Multer.File | undefined,
    actor: AuditActor,
) {
    const upload = uploadedFile(file, actor);
    return prisma.$transaction(async (tx) => {
        const aircraft = await findAircraftOr404(aircraft_UUID, tx);
        await assertReferenceOptionEnabled(
            "aircraft_document_types",
            input.document_type,
            tx,
        );
        const document = await tx.aircraftDocument.create({
            data: { aircraft_UUID, ...input, ...upload },
            select: documentSelect,
        });
        await recordAuditEvent(
            actor,
            {
                record_type: "AircraftDocument",
                record_id: document.document_UUID,
                action: "CREATE",
                summary: `Uploaded aircraft document for ${aircraft.registration}: ${document.name}`,
            },
            tx,
        );
        return document;
    });
}

export async function updateAircraftDocument(
    aircraft_UUID: string,
    document_UUID: string,
    input: UpdateInput,
    file: Express.Multer.File | undefined,
    actor: AuditActor,
) {
    if (!file && Object.keys(input).length === 0) {
        throw new HttpError(
            400,
            "Provide document details or a replacement file.",
        );
    }
    const upload = file ? uploadedFile(file, actor) : {};
    return prisma.$transaction(async (tx) => {
        const aircraft = await findAircraftOr404(aircraft_UUID, tx);
        const existing = await findDocumentOr404(
            aircraft_UUID,
            document_UUID,
            tx,
        );
        if (
            input.document_type !== undefined &&
            input.document_type !== existing.document_type
        )
            await assertReferenceOptionEnabled(
                "aircraft_document_types",
                input.document_type,
                tx,
            );
        const result = await tx.aircraftDocument.updateMany({
            where: { aircraft_UUID, document_UUID },
            data: { ...input, ...upload },
        });
        if (!result.count)
            throw new HttpError(404, "Aircraft document not found");
        const document = await findDocumentOr404(
            aircraft_UUID,
            document_UUID,
            tx,
        );
        await recordAuditEvent(
            actor,
            {
                record_type: "AircraftDocument",
                record_id: document_UUID,
                action: "UPDATE",
                summary: `Updated aircraft document for ${aircraft.registration}: ${document.name}`,
            },
            tx,
        );
        return document;
    });
}

export async function deleteAircraftDocument(
    aircraft_UUID: string,
    document_UUID: string,
    actor: AuditActor,
) {
    return prisma.$transaction(async (tx) => {
        const aircraft = await findAircraftOr404(aircraft_UUID, tx);
        const document = await findDocumentOr404(
            aircraft_UUID,
            document_UUID,
            tx,
        );
        const result = await tx.aircraftDocument.deleteMany({
            where: { aircraft_UUID, document_UUID },
        });
        if (!result.count)
            throw new HttpError(404, "Aircraft document not found");
        await recordAuditEvent(
            actor,
            {
                record_type: "AircraftDocument",
                record_id: document_UUID,
                action: "DELETE",
                summary: `Removed aircraft document for ${aircraft.registration}: ${document.name}`,
            },
            tx,
        );
        return { deleted: true };
    });
}
