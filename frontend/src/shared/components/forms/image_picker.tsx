import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import Button from "../ui/button";
import { IMAGE_ACCEPT } from "../../config/image_types";

// Controlled image picker; the caller owns the selected file and validation.
export default function ImagePicker({
    id,
    name,
    file,
    current_url,
    disabled = false,
    allow_clear = true,
    item_photo = false,
    personnel_photo = false,
    described_by,
    invalid,
    on_select,
    on_clear,
}: {
    id: string;
    name: string;
    file: File | null;
    current_url?: string | null;
    disabled?: boolean;
    allow_clear?: boolean;
    item_photo?: boolean;
    personnel_photo?: boolean;
    described_by?: string;
    invalid?: true;
    on_select: (file: File | null) => void;
    on_clear: () => void;
}) {
    const input_ref = useRef<HTMLInputElement>(null);
    const preview = useObjectUrl(file);
    const shown = preview ?? current_url ?? null;
    const has_preview = Boolean(shown);

    return (
        <div>
            <input
                ref={input_ref}
                id={id}
                name={name}
                type="file"
                accept={IMAGE_ACCEPT}
                disabled={disabled}
                aria-invalid={invalid}
                aria-describedby={described_by}
                className="sr-only"
                onChange={(event) => {
                    const selected = event.target.files?.[0] ?? null;
                    on_select(selected);
                    event.target.value = "";
                }}
            />
            <div
                className={`flex flex-col gap-4 rounded-xl border border-dashed p-4 transition-colors sm:flex-row sm:items-center ${
                    invalid
                        ? "border-red-300 bg-red-50/50"
                        : "border-slate-300 bg-slate-50"
                }`}
            >
                <div className="grid size-20 shrink-0 place-items-center self-center overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-500 sm:size-24">
                    {shown ? (
                        <img
                            src={shown}
                            alt={
                                file
                                    ? "Selected image preview"
                                    : "Current image"
                            }
                            className="size-full object-cover"
                        />
                    ) : (
                        <ImagePlus
                            size={26}
                            strokeWidth={1.75}
                            aria-hidden="true"
                        />
                    )}
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                    <p className="truncate text-sm font-medium text-slate-800">
                        {file?.name ??
                            (has_preview
                                ? personnel_photo
                                    ? "Profile photo selected"
                                    : item_photo
                                      ? "Item photo selected"
                                      : "Aircraft photo selected"
                                : "No photo selected")}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                        {file
                            ? `${Math.ceil(file.size / 1024)} KB · Ready to upload`
                            : personnel_photo
                              ? "Upload a clear profile photo of the employee."
                              : item_photo
                                ? "Add a clear photo of the inventory item."
                                : "Add a clear photo of the aircraft."}
                    </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 sm:justify-end">
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() => input_ref.current?.click()}
                        className="justify-center"
                    >
                        <ImagePlus size={16} aria-hidden="true" />
                        {has_preview
                            ? personnel_photo
                                ? "Change photo"
                                : "Change image"
                            : personnel_photo
                              ? "Choose photo"
                              : "Choose image"}
                    </Button>
                    {has_preview && allow_clear && (
                        <Button
                            type="button"
                            variant="ghost"
                            disabled={disabled}
                            onClick={() => {
                                if (input_ref.current) {
                                    input_ref.current.value = "";
                                }
                                on_clear();
                            }}
                            className="justify-center text-red-700! hover:bg-red-50!"
                        >
                            <Trash2 size={16} aria-hidden="true" />
                            Remove
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

function useObjectUrl(file: File | null) {
    const url = useMemo(
        () => (file ? URL.createObjectURL(file) : null),
        [file],
    );
    useEffect(() => {
        return () => {
            if (url) URL.revokeObjectURL(url);
        };
    }, [url]);
    return url;
}
