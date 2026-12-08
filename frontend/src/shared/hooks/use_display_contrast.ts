import { useSyncExternalStore } from "react";

export type DisplayContrast = "standard" | "high";
const storage_key = "cistrs.display.contrast";
const change_event = "cistrs:display-contrast";
let memory_value: DisplayContrast = "standard";
let memory_only = false;

function snapshot(): DisplayContrast {
    if (memory_only) return memory_value;
    try {
        return window.localStorage.getItem(storage_key) === "high"
            ? "high"
            : "standard";
    } catch {
        return memory_value;
    }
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

export function set_display_contrast(value: DisplayContrast) {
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

export default function useDisplayContrast() {
    return useSyncExternalStore(
        subscribe,
        snapshot,
        (): DisplayContrast => "standard",
    );
}
