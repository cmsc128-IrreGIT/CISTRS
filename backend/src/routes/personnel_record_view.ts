import {
    canReadPersonnelCorrection,
    correctionRequestSchema,
    sendPersonnelCorrection,
} from "../services/personnel/correction.service.js";
import { Router } from "express";
import { FEATURE } from "../config/permissions.js";
import { HttpError } from "../lib/httpError.js";
import { prisma } from "../lib/prisma.js";
import { parseOrThrow, parseUuid } from "../lib/validate.js";
import { getEmployee } from "../services/personnel.service.js";
import { getImageUrl, imageFilenameFromUrl } from "../lib/imageUpload.js";
import {
    getDocument,
    getDocumentFile,
    listDocuments,
} from "../services/personnel/document.service.js";
import { listStaffDirectory } from "../services/staff-directory.service.js";
import type { AuthUser } from "../middleware/auth.js";

// The Directory is shared; private records are available only to their owner or
// an administrator. Personnel-only accounts can inspect professional credentials.
export const personnelRecordViewRouter = Router();
personnelRecordViewRouter.use((_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
});

function canReadPrivate(actor: AuthUser, id: string) {
    return (
        actor.emp_UUID === id ||
        (actor.features.includes(FEATURE.Personnel) &&
            actor.features.includes(FEATURE.UserAccounts))
    );
}

function requirePrivate(actor: AuthUser, id: string) {
    if (!canReadPrivate(actor, id))
        throw new HttpError(
            403,
            "You can only view your own private personnel records",
        );
}

// A profile photo is an explicitly shared work-identity field, not a private credential.
// Return only a signed URL to an uploaded profile image; never a full employee object.
async function sharedProfilePhoto(emp_UUID: string) {
    const employee = await prisma.employee.findUnique({
        where: { emp_UUID },
        select: { photo: true },
    });
    const filename = imageFilenameFromUrl("profile", employee?.photo);
    return filename && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(filename)
        ? getImageUrl("profile", filename)
        : null;
}

// GET /api/personnel/record-view/:emp_UUID
// Never serialize a full employee object for a professional-only reader.
personnelRecordViewRouter.get("/:emp_UUID", async (req, res) => {
    const id = parseUuid(req.params.emp_UUID, "employee ID");
    const actor = req.user!;
    const privateAccess = canReadPrivate(actor, id);
    // Ordinary colleagues receive the same explicit allowlist as the shared Directory.
    if (!privateAccess && !actor.features.includes(FEATURE.Personnel)) {
        const [employee] = await listStaffDirectory({}, id);
        if (!employee) throw new HttpError(404, "Employee not found");
        res.json({ ...employee, photo: await sharedProfilePhoto(id) });
        return;
    }
    const training = await prisma.trainingRecord.findMany({
        where: { emp_UUID: id },
        orderBy: [{ date_completed: "desc" }, { training_UUID: "asc" }],
        select: {
            training_UUID: true,
            certificate_number: true,
            date_completed: true,
            expiry_date: true,
            training_type: { select: { training_name: true } },
            training_provider: { select: { provider_name: true } },
        },
    });
    if (privateAccess) {
        const [employee, medical] = await Promise.all([
            getEmployee(id),
            prisma.medicalCertificate.findMany({
                where: { emp_UUID: id },
                orderBy: [{ date_issued: "desc" }, { medical_UUID: "asc" }],
                select: {
                    medical_UUID: true,
                    medical_class: true,
                    date_issued: true,
                    expiry_date: true,
                    clinical_hospital: true,
                },
            }),
        ]);
        res.json({
            ...employee,
            training_records: training,
            medical_records: medical,
        });
        return;
    }
    // Explicit allowlist: basic work details and professional credentials only.
    // No personal contacts, DOB, medical information, notes or document files.
    const [employee] = await listStaffDirectory({}, id);
    if (!employee) throw new HttpError(404, "Employee not found");
    const licenses = await prisma.employeeLicense.findMany({
        where: { emp_UUID: id },
        orderBy: [{ date_issued: "desc" }, { emp_license_UUID: "asc" }],
        select: {
            emp_license_UUID: true,
            license_number: true,
            date_issued: true,
            expiry_date: true,
            license_type: { select: { license_type_name: true } },
        },
    });
    res.json({
        ...employee,
        photo: await sharedProfilePhoto(id),
        licenses,
        training_records: training,
    });
});

// GET /api/personnel/record-view/:emp_UUID/documents
// Ignore any caller-supplied employee filters: the authorized path defines scope.
personnelRecordViewRouter.get("/:emp_UUID/documents", async (req, res) => {
    const id = parseUuid(req.params.emp_UUID, "employee ID");
    requirePrivate(req.user!, id);
    const { records } = await listDocuments({ emp_UUID: id });
    res.json(records);
});

// GET /api/personnel/record-view/:emp_UUID/documents/:document_UUID/file
// Resolve an uploaded file from its owned document, never a caller's filename.
personnelRecordViewRouter.get(
    "/:emp_UUID/documents/:document_UUID/file",
    async (req, res) => {
        const id = parseUuid(req.params.emp_UUID, "employee ID");
        requirePrivate(req.user!, id);
        const documentId = parseUuid(req.params.document_UUID, "document ID");
        const document = await getDocument(documentId);
        if (document.emp_UUID !== id)
            throw new HttpError(
                403,
                "Document does not belong to this employee",
            );
        const prefix = "/api/personnel/documents/file/";
        if (!document.file_path?.startsWith(prefix))
            throw new HttpError(404, "No uploaded file");
        const filename = document.file_path.slice(prefix.length);
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(filename))
            throw new HttpError(400, "Invalid stored file name");
        // Older records can reference a filename. Refuse shared cross-owner aliases.
        const other = await prisma.personalDocument.findFirst({
            where: { file_path: document.file_path, emp_UUID: { not: id } },
            select: { document_UUID: true },
        });
        if (other) throw new HttpError(403, "File ownership is ambiguous");
        res.set("X-Content-Type-Options", "nosniff");
        res.sendFile(await getDocumentFile(filename));
    },
);

// POST /api/personnel/record-view/:emp_UUID/correction-request
// The mounted router already requires an active authenticated account.
personnelRecordViewRouter.post(
    "/:emp_UUID/correction-request",
    async (req, res) => {
        const id = parseUuid(req.params.emp_UUID, "employee ID");
        const actor = req.user!;
        if (
            actor.emp_UUID !== id ||
            canReadPersonnelCorrection(actor.features)
        ) {
            res.status(403).json({
                message:
                    "Only non-administrators may request a correction to their own personnel record",
            });
            return;
        }
        const input = parseOrThrow(correctionRequestSchema, req.body);
        const result = await sendPersonnelCorrection(actor.emp_UUID, input);
        res.status(201).json(result);
    },
);

// No mutations or fallback into the administrative Personnel router.
personnelRecordViewRouter.use((_req, res) => {
    res.status(404).json({ message: "Record view route not found" });
});
