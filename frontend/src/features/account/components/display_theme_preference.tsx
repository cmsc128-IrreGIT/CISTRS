import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useId, useState } from "react";
import useDisplayTheme, {
    set_display_theme,
    type DisplayTheme,
} from "../../../shared/hooks/use_display_theme";

const options = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
] as const;

function ThemePreview({ theme }: { theme: DisplayTheme }) {
    const dark = theme === "dark";
    const split = theme === "system";
    return (
        <svg
            viewBox="0 0 140 82"
            className="block w-full rounded-md"
            aria-hidden="true"
        >
            <rect
                width="140"
                height="82"
                rx="5"
                fill={dark ? "#0e1825" : "#e8edf3"}
            />
            <rect width="26" height="82" rx="4" fill="#0b2238" />
            <rect
                x="26"
                width="114"
                height="15"
                fill={dark ? "#223347" : "#fff"}
            />
            {[0, 1, 2, 3].map((index) => (
                <rect
                    key={index}
                    x="8"
                    y={12 + index * 17}
                    width="10"
                    height="6"
                    rx="2"
                    fill="#94a3b8"
                />
            ))}
            <rect
                x="32"
                y="22"
                width="102"
                height="17"
                rx="3"
                fill={dark ? "#223347" : "#fff"}
            />
            <rect
                x="32"
                y="45"
                width="49"
                height="29"
                rx="3"
                fill={dark ? "#223347" : "#fff"}
            />
            <rect
                x="85"
                y="45"
                width="49"
                height="29"
                rx="3"
                fill={dark ? "#223347" : "#fff"}
            />
            {split && (
                <>
                    <path d="M83 0H140V82H83Z" fill="#0e1825" />
                    <rect x="83" width="57" height="15" fill="#223347" />
                    <rect
                        x="83"
                        y="22"
                        width="51"
                        height="17"
                        rx="3"
                        fill="#223347"
                    />
                    <rect
                        x="85"
                        y="45"
                        width="49"
                        height="29"
                        rx="3"
                        fill="#223347"
                    />
                </>
            )}
        </svg>
    );
}

export default function DisplayThemePreference() {
    const id = useId();
    const theme = useDisplayTheme();
    const [storage_unavailable, set_storage_unavailable] = useState(false);
    return (
        <fieldset className="mb-4 min-w-0 border-b border-slate-200 pb-4">
            <legend className="text-sm font-semibold text-[#0b2238]">
                Appearance
            </legend>
            <p id={id + "_note"} className="mt-1 text-sm text-slate-600">
                Choose a theme for this browser. System follows your device
                appearance.
            </p>
            <div
                className="mt-3 grid grid-cols-3 gap-2 sm:max-w-lg sm:gap-3"
                aria-describedby={id + "_note"}
            >
                {options.map(({ value, label, icon: Icon }) => (
                    <label
                        key={value}
                        className="relative min-w-0 cursor-pointer"
                    >
                        <input
                            type="radio"
                            name={id}
                            value={value}
                            checked={theme === value}
                            onChange={() =>
                                set_storage_unavailable(
                                    !set_display_theme(value),
                                )
                            }
                            className="peer sr-only"
                        />
                        <span
                            className="theme-choice flex min-w-0 flex-col gap-2 rounded-lg border border-slate-300 bg-white p-1.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1d4ed8] sm:p-2"
                            data-selected={theme === value}
                        >
                            <ThemePreview theme={value} />
                            <span className="flex flex-wrap items-center justify-center gap-1 text-xs font-medium sm:text-sm">
                                <Icon size={14} aria-hidden="true" />
                                {label}
                                {theme === value && (
                                    <Check size={14} aria-hidden="true" />
                                )}
                            </span>
                        </span>
                    </label>
                ))}
            </div>
            {storage_unavailable && (
                <p role="status" className="mt-2 text-xs text-slate-600">
                    Applied for this session. Browser storage is unavailable.
                </p>
            )}
        </fieldset>
    );
}
