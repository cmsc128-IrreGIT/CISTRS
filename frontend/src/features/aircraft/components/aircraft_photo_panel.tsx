import { ImagePlus, Plane, Trash2 } from "lucide-react";
import { useContext, useRef, useState } from "react";
import { toast } from "sonner";
import { AuthContext } from "../../auth/hooks/auth_context";
import Button from "../../../shared/components/ui/button";
import ConfirmDialog from "../../../shared/components/feedback/confirm_dialog";
import {
    IMAGE_ACCEPT,
    image_type_error,
} from "../../../shared/config/image_types";
import { api_asset_url } from "../../../shared/api/uploads";
import { aircraft_service } from "../services/aircraft_service";
import type { AircraftRecord } from "../types/aircraft_types";

// Photo shown in the Aircraft Information section. Photo management uses the
// same Aircraft feature required by its API endpoints.
export default function AircraftPhotoPanel({
    record,
}: {
    record: AircraftRecord;
}) {
    const can_manage =
        useContext(AuthContext)?.user?.features.includes("Aircraft") ?? false;
    const input_ref = useRef<HTMLInputElement>(null);
    const [busy, set_busy] = useState(false);
    const [error, set_error] = useState("");
    const [confirming, set_confirming] = useState(false);
    const [image_error, set_image_error] = useState(false);
    const src = api_asset_url(record.photo_url);

    async function upload(file: File) {
        const invalid = image_type_error(file);
        if (invalid) {
            set_error(invalid);
            return;
        }
        set_error("");
        set_busy(true);
        try {
            await aircraft_service.upload_photo(record.id, file);
            toast.success("Aircraft photo updated", {
                position: "bottom-right",
            });
        } catch (cause) {
            const message =
                cause instanceof Error
                    ? cause.message
                    : "Could not upload the photo.";
            set_error(message);
            toast.error(message, { position: "bottom-right" });
        } finally {
            set_busy(false);
            if (input_ref.current) input_ref.current.value = "";
        }
    }

    async function remove() {
        set_confirming(false);
        set_busy(true);
        set_error("");
        try {
            await aircraft_service.remove_photo(record.id);
            toast.success("Aircraft photo removed", {
                position: "bottom-right",
            });
        } catch (cause) {
            const message =
                cause instanceof Error
                    ? cause.message
                    : "Could not remove the photo.";
            set_error(message);
            toast.error(message, { position: "bottom-right" });
        } finally {
            set_busy(false);
        }
    }

    return (
        <div className="space-y-3">
            <div className="grid aspect-[4/3] w-full place-content-center justify-items-center gap-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-600">
                {src && !image_error ? (
                    <img
                        src={src}
                        alt={`Photo of aircraft ${record.registration}`}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        onError={() => set_image_error(true)}
                    />
                ) : (
                    <>
                        <Plane size={24} aria-hidden="true" />
                        <span>
                            {image_error
                                ? "Photo could not be loaded"
                                : "No photo available"}
                        </span>
                    </>
                )}
            </div>

            {can_manage && (
                <div className="space-y-3">
                    <input
                        ref={input_ref}
                        type="file"
                        accept={IMAGE_ACCEPT}
                        className="sr-only"
                        aria-label="Choose aircraft photo"
                        disabled={busy}
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) void upload(file);
                        }}
                    />
                    {src ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <Button
                                variant="secondary"
                                is_loading={busy}
                                aria-label="Replace aircraft photo"
                                onClick={() => input_ref.current?.click()}
                                className="w-full justify-center px-2 text-sm"
                            >
                                <ImagePlus size={16} aria-hidden="true" />
                                Replace
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={busy}
                                aria-label="Remove aircraft photo"
                                onClick={() => set_confirming(true)}
                                className="w-full justify-center border-red-200! px-2 text-sm text-red-700! hover:bg-red-50!"
                            >
                                <Trash2 size={16} aria-hidden="true" />
                                Remove
                            </Button>
                        </div>
                    ) : (
                        <Button
                            variant="secondary"
                            is_loading={busy}
                            aria-label="Upload aircraft photo"
                            onClick={() => input_ref.current?.click()}
                            className="w-full justify-center"
                        >
                            <ImagePlus size={16} aria-hidden="true" />
                            Upload photo
                        </Button>
                    )}
                    {error && (
                        <p role="alert" className="text-sm text-red-700">
                            {error}
                        </p>
                    )}
                    <p className="text-center text-xs leading-relaxed text-slate-500">
                        JPG · PNG · WEBP · GIF
                        <span className="block">Up to 5 MB</span>
                    </p>
                </div>
            )}

            {confirming && (
                <ConfirmDialog
                    is_open
                    title="Remove aircraft photo?"
                    message={`The photo for ${record.registration} will be deleted.`}
                    confirm_text="Remove photo"
                    is_pending={busy}
                    on_cancel={() => set_confirming(false)}
                    on_confirm={remove}
                />
            )}
        </div>
    );
}
