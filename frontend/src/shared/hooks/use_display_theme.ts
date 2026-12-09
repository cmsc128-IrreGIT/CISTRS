import { useSyncExternalStore } from "react";

export type DisplayTheme = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";
const storage_key = "cistrs.display.theme";
const change_event = "cistrs:display-theme";
const media_query = "(prefers-color-scheme: dark)";
let memory_value: DisplayTheme = "light";
let memory_only = false;

function snapshot(): DisplayTheme {
    if (memory_only) return memory_value;
    try {
        const stored = window.localStorage.getItem(storage_key);
        return stored === "dark" || stored === "system" ? stored : "light";
    } catch {
        return memory_value;
    }
}

function system_dark() {
    return (
        typeof window.matchMedia === "function" &&
        window.matchMedia(media_query).matches
    );
}

function resolved_snapshot(): ResolvedTheme {
    const preference = snapshot();
    return preference === "system"
        ? system_dark()
            ? "dark"
            : "light"
        : preference;
}

function subscribe(callback: () => void) {
    window.addEventListener(change_event, callback);
    function storage_changed(event: StorageEvent) {
        if (event.key === storage_key || event.key === null) callback();
    }
    window.addEventListener("storage", storage_changed);
    return () => {
        window.removeEventListener(change_event, callback);
        window.removeEventListener("storage", storage_changed);
    };
}

function subscribe_resolved(callback: () => void) {
    const unsubscribe = subscribe(callback);
    const media =
        typeof window.matchMedia === "function"
            ? window.matchMedia(media_query)
            : undefined;
    if (media?.addEventListener) media.addEventListener("change", callback);
    else media?.addListener?.(callback);
    return () => {
        unsubscribe();
        if (media?.removeEventListener)
            media.removeEventListener("change", callback);
        else media?.removeListener?.(callback);
    };
}

export function set_display_theme(value: DisplayTheme) {
    memory_value = value;
    try {
        window.localStorage.setItem(storage_key, value);
        memory_only = false;
    } catch {
        memory_only = true;
    }
    window.dispatchEvent(new Event(change_event));
    return !memory_only;
}

export default function useDisplayTheme() {
    return useSyncExternalStore(
        subscribe,
        snapshot,
        (): DisplayTheme => "light",
    );
}

export function useResolvedDisplayTheme() {
    return useSyncExternalStore(
        subscribe_resolved,
        resolved_snapshot,
        (): ResolvedTheme => "light",
    );
}
