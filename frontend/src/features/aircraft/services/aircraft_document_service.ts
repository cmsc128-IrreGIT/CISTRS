import {
    API_BASE_URL,
    ApiError,
    api,
    api_fetch,
} from "../../../shared/api/client";

export type AircraftDocument = {
    document_UUID: string;
    aircraft_UUID: string;
    name: string;
    document_type: string;
    reference: string | null;
    date_issued: string | null;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    uploaded_by: string;
    created_at: string;
    updated_at: string;
};

export type AircraftDocumentInput = {
    name: string;
    document_type: string;
    reference: string;
    date_issued: string;
};

export const DOCUMENT_ACCEPT =
    ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export function document_file_error(file: File) {
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) {
        return "Choose a PDF, JPG or PNG file.";
    }
    if (file.size === 0 || file.size > MAX_DOCUMENT_BYTES) {
        return "Choose a non-empty file of 10 MB or less.";
    }
    return "";
}

function path(aircraft_id: string, document_id?: string) {
    const base = `/aircraft/${encodeURIComponent(aircraft_id)}/documents`;
    return document_id ? `${base}/${encodeURIComponent(document_id)}` : base;
}

function form_data(input: AircraftDocumentInput, file?: File) {
    const form = new FormData();
    for (const [key, value] of Object.entries(input))
        form.append(key, value.trim());
    if (file) form.append("file", file);
    return form;
}

export type RecentAircraftDocumentActivity = {
    audit_UUID: string;
    document_UUID: string;
    aircraft_UUID: string;
    registration: string;
    action: "CREATE" | "UPDATE" | "DELETE";
    actor_name: string;
    actor_username: string;
    changed_at: string;
};

export const aircraft_document_service = {
    recent(signal?: AbortSignal) {
        return api<RecentAircraftDocumentActivity[]>(
            "/aircraft/documents/activity",
            { signal },
        );
    },
    list(aircraft_id: string, signal?: AbortSignal) {
        return api<AircraftDocument[]>(path(aircraft_id), { signal });
    },
    create(aircraft_id: string, input: AircraftDocumentInput, file: File) {
        return api<AircraftDocument>(path(aircraft_id), {
            method: "POST",
            body: form_data(input, file),
        });
    },
    update(
        aircraft_id: string,
        document_id: string,
        input: AircraftDocumentInput,
        file?: File,
    ) {
        return api<AircraftDocument>(path(aircraft_id, document_id), {
            method: "PATCH",
            body: form_data(input, file),
        });
    },
    remove(aircraft_id: string, document_id: string) {
        return api<{ deleted: boolean }>(path(aircraft_id, document_id), {
            method: "DELETE",
        });
    },
    async download(aircraft_id: string, record: AircraftDocument) {
        const response = await api_fetch(
            `${API_BASE_URL}${path(aircraft_id, record.document_UUID)}/file`,
        );
        if (!response.ok) {
            let message = "Unable to download the document.";
            try {
                const body = await response.json();
                if (typeof body.message === "string") message = body.message;
            } catch {
                /* Use the fallback message. */
            }
            throw new ApiError(response.status, message);
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = record.original_name;
        document.body.appendChild(link);
        try {
            link.click();
        } finally {
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
    },
};
