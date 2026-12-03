import { ImagePlus, Package, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import ConfirmDialog from "../../../shared/components/feedback/confirm_dialog";
import Button from "../../../shared/components/ui/button";
import {
    IMAGE_ACCEPT,
    image_type_error,
} from "../../../shared/config/image_types";
import { api_asset_url } from "../../../shared/api/uploads";
import {
    remove_inventory_photo,
    upload_inventory_photo,
} from "../services/inventory_services";
import type { InventoryItem } from "../types/inventory_types";

export default function InventoryItemPhotoPanel({
    item,
    can_manage,
    on_saved,
}: {
    item: InventoryItem;
    can_manage: boolean;
    on_saved: () => void;
}) {
    const input_ref = useRef<HTMLInputElement>(null);
    const [busy, set_busy] = useState(false);
    const [error, set_error] = useState("");
    const [confirming, set_confirming] = useState(false);
    const [failed_src, set_failed_src] = useState<string | null>(null);
    const src = api_asset_url(item.photo_url);
    const image_error = Boolean(src && failed_src === src);

    async function upload(file: File) {
        const invalid = image_type_error(file);
        if (invalid) {
            set_error(invalid);
            return;
        }
        set_error("");
        set_busy(true);
        try {
            await upload_inventory_photo(item.part_UUID, file);
            toast.success("Item photo updated", {
                position: "bottom-right",
            });
            on_saved();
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
            await remove_inventory_photo(item.part_UUID);
            toast.success("Item photo removed", {
                position: "bottom-right",
            });
            on_saved();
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
            <div className="grid aspect-square max-w-48 place-content-center justify-items-center gap-2 overflow-hidden rounded-lg bg-slate-100 text-sm text-slate-600">
                {src && !image_error ? (
                    <img
                        src={src}
                        alt={`Photo of ${item.part_name}`}
                        className="size-full object-cover"
                        loading="lazy"
                        onError={() => set_failed_src(src)}
                    />
                ) : (
                    <>
                        <Package size={28} aria-hidden="true" />
                        <p>
                            {image_error
                                ? "Photo could not be loaded"
                                : "No item photo"}
                        </p>
                    </>
                )}
            </div>
            {can_manage && (
                <div className="max-w-48 space-y-2">
                    <input
                        ref={input_ref}
                        type="file"
                        accept={IMAGE_ACCEPT}
                        className="sr-only"
                        aria-label="Choose item photo"
                        disabled={busy}
                        onChange={(event) => {
                            const file = event.target.files?.[0];
                            event.target.value = "";
                            if (file) void upload(file);
                        }}
                    />
                    {src ? (
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                variant="secondary"
                                is_loading={busy}
                                aria-label="Replace item photo"
                                onClick={() => input_ref.current?.click()}
                                className="w-full justify-center px-2 text-sm"
                            >
                                <ImagePlus size={16} aria-hidden="true" />
                                Replace
                            </Button>
                            <Button
                                variant="secondary"
                                disabled={busy}
                                aria-label="Remove item photo"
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
                            aria-label="Upload item photo"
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
                    title="Remove item photo?"
                    message={`The photo for ${item.part_name} will be deleted.`}
                    confirm_text="Remove photo"
                    is_pending={busy}
                    on_cancel={() => set_confirming(false)}
                    on_confirm={remove}
                />
            )}
        </div>
    );
}
