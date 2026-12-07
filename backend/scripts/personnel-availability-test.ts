import {
    canAccessStaffAvailability,
    canManageStaffAvailability,
} from "../src/config/permissions.js";
// PER-02 integration test. Run from backend: npx tsx scripts/personnel-availability-test.ts
// Creates a uniquely named local test database, seeds it, starts an isolated API,
// and drops only that test database after the API has stopped.
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";

type Me = {
    emp_UUID: string;
    features: string[];
    position: { position_name: string };
};
type Availability = {
    availability_UUID: string;
    emp_UUID: string;
    date: string;
    status: "Available" | "Unavailable";
    notes: string | null;
    created_at: string;
    updated_at: string;
};

async function freePort(): Promise<number> {
    const listener = createServer();
    return new Promise((resolvePort, reject) => {
        listener.once("error", reject);
        listener.listen(0, "127.0.0.1", () => {
            const address = listener.address();
            if (!address || typeof address === "string") {
                listener.close();
                reject(new Error("Could not obtain a test port"));
                return;
            }
            listener.close((error) =>
                error ? reject(error) : resolvePort(address.port),
            );
        });
    });
}

async function stopServer(server: ChildProcess) {
    if (server.exitCode !== null || server.signalCode !== null || !server.pid)
        return;
    await new Promise<void>((done, reject) => {
        server.once("exit", () => done());
        server.once("error", reject);
        server.kill();
    });
}

async function main() {
    assert.equal(
        canManageStaffAvailability(["Availability", "User Accounts"]),
        false,
    );
    assert.equal(
        canManageStaffAvailability([
            "Availability",
            "Personnel",
            "User Accounts",
        ]),
        true,
    );
    assert.equal(
        canManageStaffAvailability(["Personnel", "User Accounts"]),
        true,
    );
    assert.equal(
        canAccessStaffAvailability(["Availability"], "First Officer"),
        true,
    );
    assert.equal(
        canAccessStaffAvailability(["Availability"], "Inventory Officer"),
        false,
    );
    const source = new URL(process.env.DATABASE_URL ?? "");
    const password = process.env.SEED_DEFAULT_PASSWORD;
    assert.ok(password, "SEED_DEFAULT_PASSWORD must be set in backend/.env");
    assert.ok(
        ["localhost", "127.0.0.1"].includes(source.hostname),
        "Local PostgreSQL only",
    );
    assert.ok(["postgresql:", "postgres:"].includes(source.protocol));
    const database = `cistrs_per02_test_${randomUUID().replaceAll("-", "")}`;
    const testUrl = new URL(source);
    testUrl.pathname = `/${database}`;
    // Always use the public schema in the newly created database.
    testUrl.searchParams.delete("schema");
    const adminDb = new Client({ connectionString: source.toString() });
    let created = false;
    let connected = false;
    let server: ChildProcess | undefined;
    try {
        await adminDb.connect();
        connected = true;
        // The identifier is generated internally from a UUID, not user input.
        await adminDb.query(`CREATE DATABASE "${database}"`);
        created = true;
        console.log(`Created isolated database: ${database}`);
        const port = await freePort();
        const env = {
            ...process.env,
            DATABASE_URL: testUrl.toString(),
            PORT: String(port),
            NOTIFICATION_JOBS: "off",
        };
        execFileSync(
            process.execPath,
            [
                resolve("node_modules/prisma/build/index.js"),
                "migrate",
                "deploy",
            ],
            { env, stdio: "inherit" },
        );
        execFileSync(
            process.execPath,
            ["--import", "tsx", "src/seeder/seed.ts"],
            { env, stdio: "inherit" },
        );
        server = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
            env,
            stdio: "inherit",
        });
        const api = `http://127.0.0.1:${port}/api`;
        let ready = false;
        for (let i = 0; i < 80; i++) {
            if (server.exitCode !== null || server.signalCode !== null)
                throw new Error("Test API exited unexpectedly");
            try {
                const response = await fetch(`${api}/health`, {
                    signal: AbortSignal.timeout(1000),
                });
                if (response.ok) {
                    ready = true;
                    break;
                }
            } catch {
                /* Wait for the isolated API to start. */
            }
            await delay(250);
        }
        assert.ok(ready, "Test API did not start");
        async function call<T = unknown>(
            method: string,
            path: string,
            expected: number,
            token?: string,
            body?: unknown,
        ): Promise<T> {
            const response = await fetch(`${api}${path}`, {
                method,
                headers: {
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    ...(body !== undefined
                        ? { "Content-Type": "application/json" }
                        : {}),
                },
                body: body === undefined ? undefined : JSON.stringify(body),
                signal: AbortSignal.timeout(10000),
            });
            const result: unknown = await response.json();
            assert.equal(
                response.status,
                expected,
                `${method} ${path}: ${JSON.stringify(result)}`,
            );
            console.log(`PASS ${method} ${path} -> ${expected}`);
            return result as T;
        }
        async function login(username: string) {
            const result = await call<{ token: string; user: Me }>(
                "POST",
                "/auth/login",
                200,
                undefined,
                { username, password },
            );
            assert.ok(result.user.features.includes("Availability"));
            return result.token;
        }
        const admin = await login("adrian.reyes");
        const manager = await login("marissa.santos");
        const pilot = await login("angela.cruz");
        const quality = await login("patricia.flores");
        const inventory = await login("joshua.garcia");
        const captain = await login("nicole.bautista");
        const adminMe = await call<Me>("GET", "/auth/me", 200, admin);
        const managerMe = await call<Me>("GET", "/auth/me", 200, manager);
        const pilotMe = await call<Me>("GET", "/auth/me", 200, pilot);
        const qualityMe = await call<Me>("GET", "/auth/me", 200, quality);
        const inventoryMe = await call<Me>("GET", "/auth/me", 200, inventory);
        const captainMe = await call<Me>("GET", "/auth/me", 200, captain);
        assert.ok(
            adminMe.features.includes("Personnel") &&
                adminMe.features.includes("User Accounts"),
        );
        for (const actor of [managerMe, pilotMe, captainMe]) {
            assert.ok(actor.features.includes("Availability"));
            assert.ok(!actor.features.includes("User Accounts"));
            assert.ok(!actor.features.includes("Personnel"));
        }
        assert.match(
            pilotMe.position.position_name,
            /\b(first officer|pilot)\b/i,
        );
        assert.match(captainMe.position.position_name, /\bcaptain\b/i);
        assert.doesNotMatch(
            managerMe.position.position_name,
            /\b(pilot|captain|first officer)\b/i,
        );
        assert.ok(
            qualityMe.features.includes("Personnel") &&
                qualityMe.features.includes("Availability"),
        );
        assert.ok(
            !inventoryMe.features.includes("Personnel") &&
                inventoryMe.features.includes("Availability"),
        );
        const base = "/personnel/availability";
        const date = "2026-12-15";
        const fields = {
            emp_UUID: pilotMe.emp_UUID,
            date,
            status: "Available",
            notes: "Private test note",
        };
        const query = `?from=${date}&to=${date}`;
        await call("GET", base, 401);
        await call("GET", base, 200, admin);
        for (const token of [manager, quality, inventory]) {
            await call("GET", base, 403, token);
        }
        await call("POST", base, 401, undefined, fields);
        await call("POST", base, 403, inventory, fields);
        await call("POST", base, 403, quality, fields);
        await call("POST", base, 403, manager, fields);
        for (const token of [admin, pilot, captain]) {
            assert.deepEqual(
                await call<Availability[]>("GET", base + query, 200, token),
                [],
            );
        }
        // Availability-only access must not unlock private employee records.
        await call("GET", "/personnel/employees", 403, pilot);
        await call("GET", "/personnel/employees", 403, manager);
        await call("GET", "/personnel/directory", 200, pilot);
        await call("GET", "/personnel/recordable-staff", 200, pilot);
        for (const token of [manager, quality, inventory]) {
            await call("GET", "/personnel/recordable-staff", 403, token);
        }
        await call("POST", base, 403, pilot, {
            ...fields,
            emp_UUID: managerMe.emp_UUID,
        });
        await call("POST", base, 403, manager, fields);
        await call("POST", base, 400, pilot, { ...fields, date: "2026-02-30" });
        await call("POST", base, 400, pilot, {
            ...fields,
            status: "Not recorded",
        });
        await call("GET", base + "?from=2026-12-16&to=2026-12-15", 400, pilot);
        const own = await call<Availability>("POST", base, 201, pilot, fields);
        assert.equal(own.emp_UUID, pilotMe.emp_UUID);
        assert.equal(own.date, date);
        assert.equal(own.notes, fields.notes);
        assert.equal(own.status, "Available");
        const path = `${base}/${own.availability_UUID}`;
        await call("POST", base, 409, pilot, fields);
        await call("GET", path, 401);
        for (const token of [inventory, manager, quality]) {
            await call("GET", path, 403, token);
        }
        await call("GET", path, 404, captain);
        assert.equal(
            (await call<Availability>("GET", path, 200, admin)).notes,
            fields.notes,
        );
        await call("PATCH", path, 403, manager, { status: "Unavailable" });
        await call("PATCH", path, 403, inventory, { status: "Unavailable" });
        await call("PATCH", path, 403, quality, { status: "Unavailable" });
        await call("PATCH", path, 404, captain, { status: "Unavailable" });
        await call("PATCH", path, 401, undefined, { status: "Unavailable" });
        await call("PATCH", path, 400, pilot, { emp_UUID: managerMe.emp_UUID });
        await call("PATCH", path, 400, pilot, {});
        await call("DELETE", path, 403, pilot);
        await call("DELETE", path, 403, manager);
        await call("DELETE", path, 403, quality);
        await call("DELETE", path, 403, inventory);
        assert.deepEqual(
            await call<Availability>("GET", path, 200, pilot),
            own,
        );
        const updated = await call<Availability>("PATCH", path, 200, pilot, {
            status: "Unavailable",
            notes: "Updated private note",
        });
        assert.equal(updated.status, "Unavailable");
        assert.equal(updated.notes, "Updated private note");
        // Read from separate authenticated sessions after the update.
        const pilotView = await call<Availability[]>(
            "GET",
            base + query,
            200,
            pilot,
        );
        assert.equal(pilotView.length, 1);
        assert.equal(pilotView[0].status, "Unavailable");
        assert.equal(pilotView[0].notes, updated.notes);
        const adminView = await call<Availability[]>(
            "GET",
            base + query,
            200,
            admin,
        );
        assert.equal(adminView[0].notes, updated.notes);
        const adminCreated = await call<Availability>(
            "POST",
            base,
            201,
            admin,
            { ...fields, emp_UUID: qualityMe.emp_UUID, notes: null },
        );
        assert.equal(adminCreated.emp_UUID, qualityMe.emp_UUID);
        await call(
            "GET",
            `${base}/${adminCreated.availability_UUID}`,
            404,
            pilot,
        );
        await call(
            "GET",
            `${base}${query}&emp_UUID=${qualityMe.emp_UUID}`,
            403,
            pilot,
        );
        const pilotRows = await call<Availability[]>(
            "GET",
            base + query,
            200,
            pilot,
        );
        assert.deepEqual(
            pilotRows.map((row) => row.availability_UUID),
            [own.availability_UUID],
        );
        const adminEdited = await call<Availability>(
            "PATCH",
            path,
            200,
            admin,
            { status: "Available" },
        );
        assert.equal(adminEdited.status, "Available");
        // Stable pagination is available only to designated administrators.
        const seen = new Set<string>();
        for (let offset = 0; offset < 2; offset++) {
            const response = await fetch(
                `${api}${base}${query}&limit=1&offset=${offset}`,
                {
                    headers: { Authorization: `Bearer ${admin}` },
                    signal: AbortSignal.timeout(10000),
                },
            );
            assert.equal(response.status, 200);
            assert.equal(response.headers.get("x-total-count"), "2");
            assert.match(
                response.headers.get("cache-control") ?? "",
                /no-store/,
            );
            const rows = (await response.json()) as Availability[];
            assert.equal(rows.length, 1);
            seen.add(rows[0].availability_UUID);
        }
        assert.equal(seen.size, 2);
        console.log(
            "PASS pagination, total count, no-store and stable ordering",
        );
        const filtered = await call<Availability[]>(
            "GET",
            `${base}${query}&emp_UUID=${pilotMe.emp_UUID}`,
            200,
            admin,
        );
        assert.equal(filtered.length, 1);
        assert.equal(filtered[0].availability_UUID, own.availability_UUID);
        assert.equal(filtered[0].status, "Available");
        await call("GET", `${base}/${randomUUID()}`, 404, admin);
        assert.deepEqual(await call("DELETE", path, 200, admin), {
            deleted: true,
        });
        await call("GET", path, 404, pilot);
        await call("PATCH", path, 404, pilot, { status: "Available" });
        await call("DELETE", path, 404, admin);
        assert.deepEqual(
            await call<Availability[]>(
                "GET",
                `${base}${query}&emp_UUID=${pilotMe.emp_UUID}`,
                200,
                admin,
            ),
            [],
        );
        const testDb = new Client({ connectionString: testUrl.toString() });
        await testDb.connect();
        try {
            const audit = await testDb.query<{
                action: string;
                actor_emp_UUID: string;
            }>(
                'SELECT "action"::text, "actor_emp_UUID" FROM "audit_event" WHERE "record_type" = $1 AND "record_id" = $2 ORDER BY "created_at", "audit_UUID"',
                ["EmployeeAvailability", own.availability_UUID],
            );
            assert.deepEqual(
                audit.rows
                    .map((row) => `${row.action}:${row.actor_emp_UUID}`)
                    .sort(),
                [
                    `CREATE:${pilotMe.emp_UUID}`,
                    `UPDATE:${pilotMe.emp_UUID}`,
                    `UPDATE:${adminMe.emp_UUID}`,
                    `DELETE:${adminMe.emp_UUID}`,
                ].sort(),
            );
            console.log(
                "PASS audit attribution and no audit events for rejected mutations",
            );
        } finally {
            await testDb.end();
        }
        const mechanic = await login("ramon.villanueva");
        for (const token of [inventory, quality, mechanic, manager]) {
            await call("GET", base, 403, token);
            await call("GET", "/personnel/recordable-staff", 403, token);
            await call("POST", base, 403, token, fields);
        }
        const captainRoster = await call<{ emp_UUID: string }[]>(
            "GET",
            "/personnel/recordable-staff",
            200,
            captain,
        );
        assert.deepEqual(
            captainRoster.map((row) => row.emp_UUID),
            [captainMe.emp_UUID],
        );
        const captainRecord = await call<Availability>(
            "POST",
            base,
            201,
            captain,
            {
                ...fields,
                emp_UUID: captainMe.emp_UUID,
                date: "2026-12-20",
                notes: "Captain-only test note",
            },
        );
        const captainPath = `${base}/${captainRecord.availability_UUID}`;
        assert.equal(
            (await call<Availability>("GET", captainPath, 200, captain)).notes,
            "Captain-only test note",
        );
        await call("GET", captainPath, 404, pilot);
        await call("DELETE", captainPath, 403, captain);
        await call("DELETE", captainPath, 200, admin);
        console.log(
            "PASS availability is restricted to pilots and designated administrators",
        );
        console.log("\nAll PER-02 integration checks passed.");
    } finally {
        try {
            if (server) await stopServer(server);
            if (created) {
                await adminDb.query(`DROP DATABASE "${database}"`);
                console.log(`Removed isolated test database: ${database}`);
            }
        } finally {
            if (connected) await adminDb.end();
        }
    }
}

main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
});
