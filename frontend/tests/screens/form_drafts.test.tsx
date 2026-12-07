import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { usePersistedForm } from "../../src/shared/hooks/use_persist_forms";

const initial = { step: 0, fields: { name: "" }, password: "" };
const options = { omit: ["password"] as (keyof typeof initial)[] };

it("restores the latest wizard step after navigation and clears it on save", () => {
    const open = () =>
        renderHook(() => usePersistedForm("draft-test", initial, options));
    const first = open();

    act(() =>
        first.result.current[1]({
            step: 2,
            fields: { name: "A draft" },
            password: "temporary-secret",
        }),
    );
    first.unmount();

    const key = "form-draft:anonymous:draft-test";
    expect(localStorage.getItem(key)).not.toContain("temporary-secret");
    const second = open();
    expect(second.result.current[0]).toEqual({
        step: 2,
        fields: { name: "A draft" },
        password: "",
    });

    act(() => second.result.current[1]((draft) => ({ ...draft, step: 1 })));
    act(() => second.result.current[2].clear());
    second.unmount();
    expect(localStorage.getItem(key)).toBeNull();
    expect(open().result.current[0]).toEqual(initial);
});
