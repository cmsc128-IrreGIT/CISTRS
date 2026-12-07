import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
    vi.unstubAllGlobals();
});

it("reads paged maintenance envelopes", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
        const path = String(input);
        const records = [
            path.includes("ad-records")
                ? { ad_UUID: "ad-1" }
                : { cpcp_UUID: "task-1" },
        ];
        return new Response(
            JSON.stringify({
                total: 1,
                records,
                page: 1,
                pageSize: 200,
                totalPages: 1,
            }),
        );
    });
    vi.stubGlobal("fetch", fetcher);

    const { maintenance_service } =
        await import("../../src/features/maintenance/services/maintenance_service");
    const [ads, tasks] = await Promise.all([
        maintenance_service.list_ad_records(),
        maintenance_service.list_cpcp_tasks(),
    ]);

    expect(ads).toEqual([{ ad_UUID: "ad-1" }]);
    expect(tasks).toEqual([{ cpcp_UUID: "task-1" }]);
});

it("loads paged logbook entries using the strict list sort parameters", async () => {
    const fetcher = vi.fn(
        async () =>
            new Response(
                JSON.stringify({
                    total: 1,
                    records: [{ sector_UUID: "sector-1" }],
                    page: 1,
                    pageSize: 200,
                    totalPages: 1,
                }),
            ),
    );
    vi.stubGlobal("fetch", fetcher);

    const { logbook_service } =
        await import("../../src/features/logbook/services/logbook_service");
    await logbook_service.load();

    expect(logbook_service.get_snapshot().records).toEqual([
        { sector_UUID: "sector-1" },
    ]);
    const query = new URL(String(fetcher.mock.calls[0][0])).searchParams;
    expect(query.get("sort_by")).toBe("flight_date");
    expect(query.get("sort_order")).toBe("desc");
    expect(query.has("order")).toBe(false);
});
