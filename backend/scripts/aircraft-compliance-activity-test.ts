// AIR-04 dashboard integration test. Run from backend: npx tsx scripts/aircraft-compliance-activity-test.ts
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

type Aircraft = { aircraft_UUID: string; registration: string };
type Me = { username: string; full_name: string; features: string[] };
type Compliance = { compliance_UUID: string };
type Activity = {
    audit_UUID: string;
    aircraft_UUID: string;
    registration: string;
    requirement: "Registration" | "Airworthiness";
    action: "CREATE" | "UPDATE";
    actor_name: string;
    actor_username: string;
    changed_at: string;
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
    const source = new URL(process.env.DATABASE_URL ?? "");
    const password = process.env.SEED_DEFAULT_PASSWORD;
    assert.ok(password, "SEED_DEFAULT_PASSWORD must be set in backend/.env");
    assert.ok(
        ["localhost", "127.0.0.1"].includes(source.hostname),
        "Local PostgreSQL only",
    );
    assert.ok(["postgresql:", "postgres:"].includes(source.protocol));
    const database = `cistrs_air04_activity_${randomUUID().replaceAll("-", "")}`;
    const testUrl = new URL(source);
    testUrl.pathname = `/${database}`;
    // Always use the public schema in the newly created database.
    testUrl.searchParams.delete("schema");
    const adminDb = new Client({ connectionString: source.toString() });
    let database_created = false;
    let connected = false;
    let server: ChildProcess | undefined;
    try {
        await adminDb.connect();
        connected = true;
        // The identifier is generated internally from a UUID, not user input.
        await adminDb.query(`CREATE DATABASE "${database}"`);
        database_created = true;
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
            return (
                await call<{ token: string }>(
                    "POST",
                    "/auth/login",
                    200,
                    undefined,
                    { username, password },
                )
            ).token;
        }
        const admin = await login("adrian.reyes");
        const manager = await login("marissa.santos");
        const viewer = await login("angela.cruz");
        const me = await call<Me>("GET", "/auth/me", 200, manager);
        assert.ok(me.features.includes("Aircraft"));
        assert.ok(!me.features.includes("Audit Trail"));
        const aircraft = await call<Aircraft[]>("GET", "/aircraft", 200, admin);
        assert.ok(aircraft.length > 0);
        const first = aircraft[0];
        const path = `/aircraft/${first.aircraft_UUID}/compliance`;
        const activity = "/aircraft/compliance/activity";
        await call("GET", activity, 401);
        await call("GET", activity, 403, viewer);
        assert.deepEqual(
            await call<Activity[]>("GET", activity, 200, manager),
            [],
        );
        const created = await call<Compliance>("POST", path, 201, manager, {
            requirement: "Registration",
            date_issued: "2025-01-01",
            expiry_date: "2099-01-01",
            remarks: "Isolated test",
        });
        await call("PATCH", `${path}/${created.compliance_UUID}`, 200, admin, {
            remarks: "Updated in isolated test",
        });
        // A rejected write must not produce an event.
        await call("POST", path, 400, admin, {});
        const rows = await call<Activity[]>("GET", activity, 200, manager);
        assert.equal(rows.length, 2);
        assert.equal(rows[0].action, "UPDATE");
        assert.equal(rows[0].actor_username, "adrian.reyes");
        assert.equal(rows[1].action, "CREATE");
        assert.equal(rows[1].actor_username, me.username);
        assert.equal(rows[1].actor_name, me.full_name || me.username);
        assert.ok(
            rows.every(
                (row) =>
                    row.aircraft_UUID === first.aircraft_UUID &&
                    row.registration === first.registration &&
                    row.requirement === "Registration" &&
                    Number.isFinite(Date.parse(row.changed_at)),
            ),
        );
        assert.deepEqual(
            await call<Activity[]>("GET", activity, 200, admin),
            rows,
        );
        console.log(
            "\nAll AIR-04 compliance activity integration checks passed.",
        );
    } finally {
        try {
            if (server) await stopServer(server);
            if (database_created) {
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
