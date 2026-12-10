import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
    restock_today,
    restock_date_is_valid,
} from "../src/services/inventory/restock_date.js";

const now = new Date("2026-12-08T16:00:00.000Z"); // Dec 9, midnight in Manila
const cases: [string, boolean][] = [
    ["2026-12-08", false],
    ["2026-12-09", true],
    ["2026-12-10", true],
    ["2027-02-29", false],
    ["2028-02-29", true],
    ["2026-13-01", false],
    ["2026-12-9", false],
    ["", false],
    ["0000-01-01", false],
];
assert.equal(restock_today(new Date("2026-12-08T15:59:59.999Z")), "2026-12-08");
assert.equal(restock_today(now), "2026-12-09");
for (const [value, valid] of cases)
    assert.equal(restock_date_is_valid(value, now), valid, value);
console.log(`Passed ${cases.length + 2} restock date policy checks.`);

async function live() {
    const origin = new URL(process.env.API_URL ?? "http://localhost:5000");
    if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
        throw new Error("Local API only");
    const password = process.env.SEED_DEFAULT_PASSWORD;
    if (!password)
        throw new Error("SEED_DEFAULT_PASSWORD must be set in backend .env");
    const username = process.env.INVENTORY_QA_MANAGER ?? "joshua.garcia";
    const login = await fetch(new URL("/api/auth/login", origin), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
    });
    assert.equal(login.status, 200, "login");
    const { token } = (await login.json()) as { token: string };
    const headers = {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
    };
    try {
        const meResponse = await fetch(new URL("/api/auth/me", origin), {
            headers,
        });
        assert.equal(meResponse.status, 200);
        const me = (await meResponse.json()) as { features: string[] };
        assert.ok(
            me.features.includes("Inventory"),
            "Test account needs Inventory access",
        );
        const today = restock_today();
        const relative = (days: number) =>
            new Date(Date.parse(today + "T00:00:00.000Z") + days * 86400000)
                .toISOString()
                .slice(0, 10);
        // Nonexistent IDs prevent inserts even when the supplied date is valid.
        const payload = {
            part_UUID: randomUUID(),
            location_UUID: randomUUID(),
            quantity: 1,
            reason: "QA date validation",
        };
        const checks: [string, string, number][] = [
            ["yesterday", relative(-1), 400],
            ["invalid calendar date", "2027-02-30", 400],
            ["invalid date format", "not-a-date", 400],
            ["today", today, 404],
            ["tomorrow", relative(1), 404],
        ];
        for (const [label, needed_by, expected] of checks) {
            const response = await fetch(
                new URL("/api/inventory/requests", origin),
                {
                    method: "POST",
                    headers,
                    body: JSON.stringify({ ...payload, needed_by }),
                },
            );
            assert.equal(response.status, expected, label + " request status");
            console.log(label + ": " + response.status + " as expected");
        }
        console.log("Passed 5 live date probes; no restock records created.");
    } finally {
        await fetch(new URL("/api/auth/logout", origin), {
            method: "POST",
            headers,
        });
    }
}
if (process.argv.includes("--live"))
    void live().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    });
