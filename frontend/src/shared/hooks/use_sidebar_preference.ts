import { useSyncExternalStore } from "react";

const storage_key = "cistrs.sidebar.collapsed";
const position_storage_key = "cistrs.sidebar.position";
const back_position_storage_key = "cistrs.back-button.position";
export type SidebarPosition = "left" | "right";
let memory_position: SidebarPosition = "left";
let position_memory_only = false;
const change_event = "cistrs:sidebar-preference";
let memory_value = false;
let memory_only = false;

function snapshot() {
    if (memory_only) return memory_value;
    try {
        return window.localStorage.getItem(storage_key) === "true";
    } catch {
        return memory_value;
    }
}

function subscribe(callback: () => void) {
    window.addEventListener(change_event, callback);
    function storage_changed(event: StorageEvent) {
        if (
            event.key === storage_key ||
            event.key === position_storage_key ||
            event.key === back_position_storage_key ||
            event.key === null
        )
            callback();
    }
    window.addEventListener("storage", storage_changed);
    return () => {
        window.removeEventListener(change_event, callback);
        window.removeEventListener("storage", storage_changed);
    };
}

export function set_sidebar_collapsed(collapsed: boolean) {
    memory_value = collapsed;
    try {
        window.localStorage.setItem(storage_key, String(collapsed));
        memory_only = false;
    } catch {
        memory_only = true;
    }
    window.dispatchEvent(new Event(change_event));
}

export default function useSidebarPreference() {
    return useSyncExternalStore(subscribe, snapshot, () => false);
}

function position_snapshot(): SidebarPosition {
    if (position_memory_only) return memory_position;
    try {
        return window.localStorage.getItem(position_storage_key) === "right"
            ? "right"
            : "left";
    } catch {
        return memory_position;
    }
}

export function set_sidebar_position(position: SidebarPosition) {
    memory_position = position;
    try {
        window.localStorage.setItem(position_storage_key, position);
        position_memory_only = false;
    } catch {
        position_memory_only = true;
    }
    window.dispatchEvent(new Event(change_event));
}

export function useSidebarPosition() {
    return useSyncExternalStore(
        subscribe,
        position_snapshot,
        (): SidebarPosition => "left",
    );
}

export type BackButtonPosition = "left" | "right";
let memory_back_position: BackButtonPosition = "right";
let back_position_memory_only = false;

function back_position_snapshot(): BackButtonPosition {
    if (back_position_memory_only) return memory_back_position;
    try {
        return window.localStorage.getItem(back_position_storage_key) === "left"
            ? "left"
            : "right";
    } catch {
        return memory_back_position;
    }
}

export function set_back_button_position(position: BackButtonPosition) {
    memory_back_position = position;
    try {
        window.localStorage.setItem(back_position_storage_key, position);
        back_position_memory_only = false;
    } catch {
        back_position_memory_only = true;
    }
    window.dispatchEvent(new Event(change_event));
}

export function useBackButtonPosition() {
    return useSyncExternalStore(
        subscribe,
        back_position_snapshot,
        (): BackButtonPosition => "right",
    );
}
