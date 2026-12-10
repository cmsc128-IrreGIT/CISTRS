import { describe, expect, it } from "vitest";
import {
    compact_record_reference,
    decode_record_reference,
    compact_record_path,
} from "../../src/shared/utils/record_route_reference";

const uuid = "92000000-0000-4000-8000-000000000002";
const another = "92000000-0000-4000-8000-000000000003";
const token = compact_record_reference(uuid);

describe("compact detail route references", () => {
    it("round trips every UUID byte without truncating record identity", () => {
        expect(token).toMatch(/^~[A-Za-z0-9_-]{22}$/);
        expect(decode_record_reference(token)).toBe(uuid);
        expect(compact_record_reference(another)).not.toBe(token);
        expect(
            decode_record_reference(
                compact_record_reference(
                    "ffffffff-ffff-ffff-ffff-ffffffffffff",
                ),
            ),
        ).toBe("ffffffff-ffff-ffff-ffff-ffffffffffff");
    });
    it.each(["aircraft", "inventory", "logbook"])(
        "canonicalizes %s details once",
        (module) => {
            const path = compact_record_path("/" + module + "/" + uuid);
            expect(path).toBe("/" + module + "/" + token);
            expect(compact_record_path(path)).toBe(path);
        },
    );
    it("preserves nested status and edit routes", () => {
        expect(compact_record_path("/aircraft/" + uuid + "/status")).toBe(
            "/aircraft/" + token + "/status",
        );
        expect(compact_record_path("/inventory/" + uuid + "/edit")).toBe(
            "/inventory/" + token + "/edit",
        );
        expect(compact_record_path("/logbook/" + uuid + "/edit")).toBe(
            "/logbook/" + token + "/edit",
        );
    });
    it("retains legacy IDs, unrelated paths and malformed references", () => {
        expect(decode_record_reference(undefined)).toBeUndefined();
        expect(decode_record_reference(uuid)).toBe(uuid);
        expect(decode_record_reference("sector-1")).toBe("sector-1");
        expect(decode_record_reference("~bad")).toBe("~bad");
        for (const path of [
            "/inventory/new",
            "/inventory/history",
            "/logbook/report",
            "/personnel/" + uuid,
            "/aircraft/" + uuid + "/edit",
        ]) {
            expect(compact_record_path(path)).toBe(path);
        }
    });
});
