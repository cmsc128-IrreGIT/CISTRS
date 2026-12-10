import { afterEach, expect, it, vi } from "vitest";
import { get_open_restock_request_count } from "../../src/features/inventory/services/inventory_services";
import { set_token } from "../../src/shared/api/client";

afterEach(() => {
    set_token(null);
    vi.unstubAllGlobals();
});

it("uses the server's filtered total, not the number of rows returned", async () => {
    set_token("test-token");
    const fetch_mock = vi
        .fn()
        .mockResolvedValue(Response.json({ total: 250, records: [{}] }));
    vi.stubGlobal("fetch", fetch_mock);
    expect(await get_open_restock_request_count()).toBe(250);
    const [url, init] = fetch_mock.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe("/api/inventory/requests");
    expect(new URL(String(url)).searchParams.get("status")).toBe("PENDING");
    expect(new URL(String(url)).searchParams.get("limit")).toBe("1");
    expect(new Headers(init.headers).get("Authorization")).toBe(
        "Bearer test-token",
    );
});

it("rejects a malformed total instead of showing a false zero", async () => {
    vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(Response.json({ records: [] })),
    );
    await expect(get_open_restock_request_count()).rejects.toThrow(
        "Invalid restock request count",
    );
});

it("preserves authorization errors", async () => {
    vi.stubGlobal(
        "fetch",
        vi
            .fn()
            .mockResolvedValue(
                Response.json({ message: "Forbidden" }, { status: 403 }),
            ),
    );
    await expect(get_open_restock_request_count()).rejects.toMatchObject({
        status: 403,
    });
});
