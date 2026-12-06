export type InboxView = "all" | "unread";

function key(account_id: string) {
    return "cistrs.notifications.default-view." + account_id;
}

// A display preference, not a notification delivery rule. Scoped to each account.
export function get_default_inbox_view(account_id: string): InboxView {
    try {
        return window.localStorage.getItem(key(account_id)) === "unread"
            ? "unread"
            : "all";
    } catch {
        return "all";
    }
}

export function save_default_inbox_view(
    account_id: string,
    view: InboxView,
): boolean {
    try {
        window.localStorage.setItem(key(account_id), view);
        return true;
    } catch {
        return false;
    }
}
