import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma.js";

const API = "http://localhost:5000";
const PASSWORD = process.env.SEED_DEFAULT_PASSWORD;

const aircraft_ids: string[] = [];

async function call(
    method: string,
    path: string,
    expected: number,
    token?: string,
    body?: unknown,
) {
    const response = await fetch(`${API}${path}`, {
        method,
        headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(body !== undefined
                ? { "Content-Type": "application/json" }
                : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const json = await response.json();

    assert.equal(
        response.status,
        expected,
        `${method} ${path}: ${JSON.stringify(json)}`,
    );

    console.log(`PASS ${method} ${path} -> ${expected}`);

    return json;
}

async function login(username: string): Promise<string> {
    const result = await call("POST", "/api/auth/login", 200, undefined, {
        username,
        password: PASSWORD,
    });

    return result.token;
}

async function main() {
    if (!PASSWORD) {
        throw new Error("SEED_DEFAULT_PASSWORD is not set in .env");
    }

    const database_url = new URL(process.env.DATABASE_URL ?? "");
    assert.ok(
        ["localhost", "127.0.0.1"].includes(database_url.hostname),
        "Run this test against a local database only",
    );

    const admin = await login("adrian.reyes");

    const me = await call("GET", "/api/auth/me", 200, admin);

    assert.ok(
        me.features.includes("Aircraft Compliance Management"),
        "Management permission is missing",
    );

    const existing = await prisma.aircraft.findFirstOrThrow();

    for (let i = 0; i < 2; i++) {
        const aircraft = await prisma.aircraft.create({
            data: {
                registration: `TST-${randomUUID().slice(0, 8)}`,
                aircraft_type_UUID: existing.aircraft_type_UUID,
                aircraft_status_UUID: existing.aircraft_status_UUID,
            },
        });

        aircraft_ids.push(aircraft.aircraft_UUID);
    }

    const [aircraft, other_aircraft] = aircraft_ids;
    const path = `/api/aircraft/${aircraft}/compliance`;
    const other_path = `/api/aircraft/${other_aircraft}/compliance`;

    const input = {
        requirement: "Registration",
        date_issued: "2025-01-01",
        expiry_date: "2099-01-01",
        remarks: "Temporary AIR-04 test record",
    };

    // Authentication and empty state
    await call("GET", path, 401);

    const empty = await call("GET", path, 200, admin);
    assert.deepEqual(empty, []);

    // Invalid inputs
    await call("POST", path, 400, admin, {});
    await call("POST", path, 400, admin, {
        ...input,
        date_issued: "2026-02-30",
    });

    await call("POST", path, 400, admin, {
        ...input,
        expiry_date: "2024-01-01",
    });

    // Create and verify persistence
    const created = await call("POST", path, 201, admin, input);

    assert.equal(created.aircraft_UUID, aircraft);
    assert.equal(created.status, "Current");

    const record_path = `${path}/${created.compliance_UUID}`;

    const records = await call("GET", path, 200, admin);
    assert.equal(records.length, 1);
    assert.equal(records[0].compliance_UUID, created.compliance_UUID);

    // Duplicate requirement
    await call("POST", path, 409, admin, input);

    // Correct aircraft association
    const other_records = await call("GET", other_path, 200, admin);
    assert.deepEqual(other_records, []);

    await call(
        "PATCH",
        `${other_path}/${created.compliance_UUID}`,
        404,
        admin,
        { remarks: "Invalid aircraft association" },
    );

    // Update and expiry status
    const updated = await call("PATCH", record_path, 200, admin, {
        expiry_date: "2025-12-31",
    });

    assert.equal(updated.status, "Expired");

    const no_expiry = await call("PATCH", record_path, 200, admin, {
        expiry_date: null,
    });

    assert.equal(no_expiry.status, "No expiry recorded");

    // Authorization
    const viewer = await login("angela.cruz");
    const viewer_me = await call("GET", "/api/auth/me", 200, viewer);

    assert.ok(
        !viewer_me.features.includes("Aircraft Compliance Management"),
        "Choose a test account without management permission",
    );

    await call(
        "GET",
        path,
        viewer_me.features.includes("Aircraft") ? 200 : 403,
        viewer,
    );

    await call("POST", path, 403, viewer, input);

    await call("PATCH", record_path, 403, viewer, {
        remarks: "Unauthorized update",
    });

    // Verify audit records
    const events = await prisma.auditEvent.findMany({
        where: {
            record_type: "AircraftComplianceRecord",
            record_id: created.compliance_UUID,
        },
    });

    assert.equal(events.length, 3);

    console.log("\nAll aircraft compliance API checks passed.");
}

async function cleanup(ids = aircraft_ids) {
    if (ids.length === 0) return;

    await prisma.$transaction([
        prisma.aircraftComplianceRecord.deleteMany({
            where: { aircraft_UUID: { in: ids } },
        }),
        prisma.aircraft.deleteMany({
            where: { aircraft_UUID: { in: ids } },
        }),
    ]);

    console.log("Temporary aircraft and compliance records removed.");
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        try {
            await cleanup();
        } finally {
            await prisma.$disconnect();
        }
    });
