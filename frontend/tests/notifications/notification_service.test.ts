import { afterEach, describe, expect, it, vi } from "vitest";
import { create_notifications_store } from "../../src/features/notifications/data/notifications_store";
import { notification_service } from "../../src/features/notifications/services/notification_service";
import type { NotificationRecord } from "../../src/features/notifications/types/notification_types";

import {
    notificationsApi,
    type NotificationItem,
} from "../../src/shared/api/client";

afterEach(() => vi.restoreAllMocks());
const api_row: NotificationItem = {
    recipient_UUID: "recipient-1",
    notification_UUID: "notification-1",
    title: "Demo",
    message: "Demo",
    severity: "Info",
    category: "Inventory",
    event_code: "INV_LOW_STOCK",
    created_at: "2026-10-08T00:00:00Z",
    read_at: null,
    is_read: false,
};
const seed: NotificationRecord[] = [
    {
        id: "1",
        title: "Demo",
        message: "Demo",
        category: "system",
        to: null,
        created_at: "2026-10-08T00:00:00Z",
        read_at: null,
    },
    {
        id: "2",
        title: "Read",
        message: "Demo",
        category: "inventory",
        to: "/inventory",
        created_at: "2026-10-08T00:00:00Z",
        read_at: "2026-10-08T01:00:00Z",
    },
];
describe("notification read state", () => {
    it("preserves earlier snapshots and read timestamps while marking all read once", () => {
        const store = create_notifications_store(seed);
        const original = store.get_snapshot();
        const listener = vi.fn();
        store.subscribe(listener);
        store.mark_all_read();
        expect(original[0].read_at).toBeNull();
        expect(store.get_snapshot()[0].read_at).not.toBeNull();
        expect(store.get_snapshot()[1].read_at).toBe(seed[1].read_at);
        store.mark_all_read();
        expect(listener).toHaveBeenCalledOnce();
        store.set_read("1", false);
        expect(store.get_snapshot()[0].read_at).toBeNull();
        expect(() => store.set_read("missing", true)).toThrow(
            "Notification not found.",
        );
    });
    it("loads every page and returns separate normalized records", async () => {
        const list = vi
            .spyOn(notificationsApi, "list")
            .mockResolvedValueOnce({
                items: [api_row],
                total: 2,
                unread_count: 2,
                page: 1,
                limit: 100,
            })
            .mockResolvedValueOnce({
                items: [{ ...api_row, recipient_UUID: "recipient-2" }],
                total: 2,
                unread_count: 2,
                page: 2,
                limit: 100,
            });
        const rows = await notification_service().list();
        expect(list).toHaveBeenNthCalledWith(1, { limit: 100, page: 1 });
        expect(list).toHaveBeenNthCalledWith(2, { limit: 100, page: 2 });
        expect(rows.map((row) => row.id)).toEqual([
            "recipient-1",
            "recipient-2",
        ]);
        expect(rows[0]).toMatchObject({
            category: "inventory",
            to: "/inventory",
            read_at: null,
        });
        rows[0].title = "Changed";
        expect(api_row.title).toBe("Demo");
    });
    it("delegates recipient read and category bulk read to the authenticated API", async () => {
        const markRead = vi
            .spyOn(notificationsApi, "markRead")
            .mockResolvedValue({
                recipient_UUID: "recipient-1",
                is_read: true,
            });
        const markAll = vi
            .spyOn(notificationsApi, "markAllRead")
            .mockResolvedValue({ updated: 1 });
        const inbox = notification_service();
        await inbox.set_read("recipient-1", true);
        await inbox.mark_all_read("inventory");
        expect(markRead).toHaveBeenCalledWith("recipient-1");
        expect(markAll).toHaveBeenCalledWith("Inventory");
        await expect(inbox.set_read("recipient-1", false)).rejects.toThrow(
            "not supported",
        );
        expect(markRead).toHaveBeenCalledTimes(1);
    });
});
