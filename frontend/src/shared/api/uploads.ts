import { API_BASE_URL, ApiError, api_fetch } from "./client";

// Uploaded files are returned as API paths ("/api/aircraft/photos/file/...")
// and need the API origin to be loaded by the browser.
export function api_asset_url(path: string | null | undefined) {
    if (!path) return null;
    if (/^https?:\/\//i.test(path) || path.startsWith("blob:")) return path;
    return `${API_BASE_URL.replace(/\/api$/, "")}${path}`;
}

// Read the error message the API sends for a failed upload.
async function upload_error(response: Response) {
    let message = "The file could not be uploaded.";
    try {
        const body = await response.json();
        if (typeof body.message === "string") message = body.message;
    } catch {
        /* Keep the fallback for non-JSON errors. */
    }
    return new ApiError(response.status, message);
}

// Send multipart/form-data (for example a photo) to the API.
export async function api_upload<T>(path: string, body: FormData): Promise<T> {
    const response = await api_fetch(`${API_BASE_URL}${path}`, {
        method: "POST",
        body,
    });
    if (!response.ok) throw await upload_error(response);
    return response.json() as Promise<T>;
}

// Same as api_upload but replaces an existing resource (HTTP PUT).
export async function api_put_upload<T>(
    path: string,
    body: FormData,
): Promise<T> {
    const response = await api_fetch(`${API_BASE_URL}${path}`, {
        method: "PUT",
        body,
    });
    if (!response.ok) throw await upload_error(response);
    return response.json() as Promise<T>;
}
