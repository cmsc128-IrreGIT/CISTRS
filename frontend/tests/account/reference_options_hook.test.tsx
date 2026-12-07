import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api } from "../../src/shared/api/client";
import useReferenceOptions from "../../src/shared/hooks/use_reference_options";

vi.mock("../../src/shared/api/client", () => ({ api: vi.fn() }));

it("loads managed units using the authenticated lookup endpoint", async () => {
    vi.mocked(api).mockResolvedValueOnce([
        { id: "one", name: "roll" },
        null,
        { name: 123 },
    ]);
    const { result } = renderHook(() => useReferenceOptions("inventory_units"));
    await waitFor(() => expect(result.current).toEqual(["roll"]));
    expect(api).toHaveBeenCalledWith(
        "/lookups/reference-options/inventory_units",
        {
            signal: expect.any(AbortSignal),
        },
    );
});

it("deduplicates normalized lookup labels without changing their spelling", async () => {
    vi.mocked(api).mockResolvedValueOnce([
        { name: "Box" },
        { name: " box " },
        { name: "Flight  Operations" },
        { name: "flight operations" },
        { name: "Set" },
    ]);
    const { result } = renderHook(() => useReferenceOptions("inventory_units"));
    await waitFor(() =>
        expect(result.current).toEqual(["Box", "Flight  Operations", "Set"]),
    );
});

it("collapses known unit aliases but not different measurements", async () => {
    vi.mocked(api).mockResolvedValueOnce(
        ["pcs", "pieces", "L", "litres", "ml", "box", "boxes"].map((name) => ({
            name,
        })),
    );
    const { result } = renderHook(() => useReferenceOptions("inventory_units"));
    await waitFor(() =>
        expect(result.current).toEqual(["pcs", "L", "ml", "box"]),
    );
});
