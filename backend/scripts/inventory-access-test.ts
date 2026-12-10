import "dotenv/config";
import assert from "node:assert/strict";
import { canManageInventory } from "../src/config/inventory_access.js";

const inventory = ["Inventory"];
const allCore = [
    "Dashboard",
    "Inventory",
    "Aircraft",
    "Maintenance",
    "Logbook",
    "Personnel",
    "Availability",
    "Notifications",
    "User Accounts",
];
const cases: [string, string[], boolean][] = [
    ["President / CEO", inventory, true],
    ["Accountable Manager", inventory, true],
    ["Inventory Officer", inventory, true],
    ["Chief Aircraft Mechanic", inventory, false],
    ["Maintenance Personnel", inventory, false],
    ["Pilot & Mechanic", inventory, false],
    ["Inventory & Mechanic", inventory, true],
    ["Pilot Inventory Mechanic", inventory, false],
    ["Quality Manager", inventory, true],
    ["Chief Aircraft Mechanic", allCore, false],
    ["President / CEO", [], false],
    ["Inventory Officer", ["Dashboard"], false],
];
for (const [position, features, expected] of cases) {
    assert.equal(canManageInventory(features, position), expected, position);
}
console.log(`Passed ${cases.length} inventory authorization policy cases.`);

// Optional real-server probes. All write-shaped probes contain invalid IDs or
// missing required input, so even a permitted account cannot change inventory.
async function live() {
    const origin = new URL(process.env.API_URL ?? "http://localhost:5000");
    if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))
        throw new Error("Local API only");
    const password = process.env.SEED_DEFAULT_PASSWORD;
    if (!password)
        throw new Error(
            "SEED_DEFAULT_PASSWORD is not configured in backend .env",
        );
    const accountCases = [
        {
            username: process.env.INVENTORY_QA_MANAGER ?? "joshua.garcia",
            manage: true,
        },
        {
            username: process.env.INVENTORY_QA_MECHANIC ?? "ramon.villanueva",
            manage: false,
        },
    ];
    const probes: [string, string][] = [
        ["POST", "/parts"],
        ["PATCH", "/parts/not-a-uuid"],
        ["PUT", "/parts/not-a-uuid/photo"],
        ["DELETE", "/parts/not-a-uuid/photo"],
        ["POST", "/parts/not-a-uuid/decommission"],
        ["POST", "/parts/not-a-uuid/reactivate"],
        ["POST", "/parts/not-a-uuid/stock/not-a-uuid/receive"],
        ["PUT", "/parts/not-a-uuid/stock/not-a-uuid"],
        ["POST", "/parts/not-a-uuid/aircraft"],
        ["POST", "/parts/not-a-uuid/aircraft/not-a-uuid/return"],
    ];
    for (const account of accountCases) {
        const login = await fetch(new URL("/api/auth/login", origin), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: account.username, password }),
        });
        assert.equal(login.status, 200, account.username + " login");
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
            const me = (await meResponse.json()) as {
                features: string[];
                position: { position_name: string };
            };
            assert.ok(
                me.features.includes("Inventory"),
                account.username + " must have Inventory feature for this test",
            );
            assert.equal(
                canManageInventory(me.features, me.position.position_name),
                account.manage,
                account.username + " test account has unexpected access",
            );
            const read = await fetch(
                new URL("/api/inventory/parts?limit=1&offset=0", origin),
                { headers },
            );
            assert.equal(
                read.status,
                200,
                account.username + " inventory read",
            );
            for (const [method, path] of probes) {
                const response = await fetch(
                    new URL("/api/inventory" + path, origin),
                    {
                        method,
                        headers,
                        body: method === "DELETE" ? undefined : "{}",
                    },
                );
                assert.equal(
                    response.status,
                    account.manage ? 400 : 403,
                    account.username + " " + method + " " + path,
                );
            }
            console.log(
                account.username +
                    ": read access and " +
                    probes.length +
                    " mutation authorization checks passed",
            );
        } finally {
            await fetch(new URL("/api/auth/logout", origin), {
                method: "POST",
                headers,
            });
        }
    }
}
if (process.argv.includes("--live"))
    void live().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    });
