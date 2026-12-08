import { useId, useState } from "react";
import StyledSelect from "../../../shared/components/ui/styled_select";
import useDisplayContrast, {
    set_display_contrast,
} from "../../../shared/hooks/use_display_contrast";

export default function DisplayContrastPreference() {
    const id = useId();
    const contrast = useDisplayContrast();
    const [storage_unavailable, set_storage_unavailable] = useState(false);
    return (
        <div className="mt-4 grid min-w-0 grid-cols-1 items-center gap-3 border-t border-slate-200 pt-4 @lg/settings:grid-cols-[minmax(0,1fr)_10rem]">
            <div>
                <label
                    htmlFor={id}
                    className="text-sm font-semibold text-[#0b2238]"
                >
                    Display contrast
                </label>
                <p id={id + "_note"} className="mt-1 text-sm text-slate-600">
                    Improve the visibility of text and controls in bright
                    lighting. Applies to this browser.
                </p>
            </div>
            <div className="w-full min-w-0">
                <StyledSelect
                    id={id}
                    aria-describedby={id + "_note"}
                    value={contrast}
                    options={[
                        { value: "standard", label: "Standard" },
                        { value: "high", label: "High contrast" },
                    ]}
                    on_change={(next) =>
                        set_storage_unavailable(
                            !set_display_contrast(
                                next === "high" ? "high" : "standard",
                            ),
                        )
                    }
                    className="min-h-11"
                />
            </div>
            {storage_unavailable && (
                <p
                    role="status"
                    className="text-xs text-slate-600 @lg/settings:col-span-2"
                >
                    Applied for this session. Browser storage is unavailable.
                </p>
            )}
        </div>
    );
}
