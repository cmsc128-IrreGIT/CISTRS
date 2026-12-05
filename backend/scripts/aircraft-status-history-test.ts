// AIR-03 integration test. Run from backend: npx tsx scripts/aircraft-status-history-test.ts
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

type Status = { aircraft_status_UUID: string; status_name: string };
type Aircraft = {
    aircraft_UUID: string;
    status: Status;
    current_hours: number;
};
type History = {
    history_UUID: string;
    aircraft_UUID: string;
    previous_status_UUID: string;
    previous_status_name: string;
    new_status_UUID: string;
    new_status_name: string;
    actor_emp_UUID: string;
    actor_account_UUID: string;
    actor_username: string;
    actor_name: string;
    changed_at: string;
};
type Me = {
    emp_UUID: string;
    account_UUID: string;
    username: string;
    full_name: string;
    features: string[];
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
    const database = `cistrs_air03_test_${randomUUID().replaceAll("-", "")}`;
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
        const viewer = await login("angela.cruz");
        const manager = await login("marissa.santos");
        await call("GET", "/aircraft/status-history", 401);
        await call("GET", "/aircraft/status-history", 403, viewer);
        assert.deepEqual(
            await call<History[]>(
                "GET",
                "/aircraft/status-history",
                200,
                manager,
            ),
            [],
        );
        const me = await call<Me>("GET", "/auth/me", 200, admin);
        const viewerMe = await call<Me>("GET", "/auth/me", 200, viewer);
        assert.ok(me.features.includes("Aircraft"));
        assert.ok(!viewerMe.features.includes("Aircraft"));
        const aircraft = await call<Aircraft[]>("GET", "/aircraft", 200, admin);
        assert.ok(
            aircraft.length >= 2,
            "At least two seeded aircraft are required",
        );
        const [first, other] = aircraft;
        const original = first.status;
        const statuses = await call<Status[]>(
            "GET",
            "/aircraft/statuses",
            200,
            admin,
        );
        const next = statuses.find(
            (status) =>
                status.aircraft_status_UUID !== original.aircraft_status_UUID,
        );
        assert.ok(next, "A different aircraft status is required");
        const base = `/aircraft/${first.aircraft_UUID}`;
        const history = `${base}/status-history`;
        const status = `${base}/status`;
        await call("GET", history, 401);
        await call("GET", history, 403, viewer);
        await call(
            "GET",
            `/aircraft/${randomUUID()}/status-history`,
            404,
            admin,
        );
        assert.deepEqual(await call<History[]>("GET", history, 200, admin), []);
        await call("PATCH", status, 403, viewer, {
            aircraft_status_UUID: next.aircraft_status_UUID,
        });
        await call("PATCH", status, 404, admin, {
            aircraft_status_UUID: randomUUID(),
        });
        assert.deepEqual(await call<History[]>("GET", history, 200, admin), []);
        // Both status-write endpoints must produce actual status transitions.
        const updated = await call<Aircraft>("PATCH", status, 200, admin, {
            aircraft_status_UUID: next.aircraft_status_UUID,
        });
        assert.equal(
            updated.status.aircraft_status_UUID,
            next.aircraft_status_UUID,
        );
        const entries = await call<History[]>("GET", history, 200, admin);
        assert.equal(entries.length, 1);
        const entry = entries[0];
        assert.equal(entry.aircraft_UUID, first.aircraft_UUID);
        assert.equal(entry.previous_status_UUID, original.aircraft_status_UUID);
        assert.equal(entry.previous_status_name, original.status_name);
        assert.equal(entry.new_status_UUID, next.aircraft_status_UUID);
        assert.equal(entry.new_status_name, next.status_name);
        assert.equal(entry.actor_emp_UUID, me.emp_UUID);
        assert.equal(entry.actor_account_UUID, me.account_UUID);
        assert.equal(entry.actor_username, me.username);
        assert.equal(entry.actor_name, me.full_name || me.username);
        assert.ok(Number.isFinite(Date.parse(entry.changed_at)));
        await call("PATCH", status, 200, admin, {
            aircraft_status_UUID: next.aircraft_status_UUID,
        });
        await call("PATCH", status, 200, admin, {
            current_hours: first.current_hours + 1,
        });
        assert.equal(
            (await call<History[]>("GET", history, 200, admin)).length,
            1,
        );
        await call("POST", status, 201, admin, {
            aircraft_status_UUID: original.aircraft_status_UUID,
        });
        const final = await call<History[]>("GET", history, 200, admin);
        assert.equal(final.length, 2);
        assert.equal(final[0].previous_status_UUID, next.aircraft_status_UUID);
        assert.equal(final[0].new_status_UUID, original.aircraft_status_UUID);
        assert.equal(final[1].history_UUID, entry.history_UUID);
        const recent = await call<
            (History & { aircraft: { registration: string } })[]
        >("GET", "/aircraft/status-history", 200, manager);
        assert.equal(recent.length, 2);
        assert.deepEqual(
            recent.map((row) => row.history_UUID),
            final.map((row) => row.history_UUID),
        );
        assert.ok(
            recent.every(
                (row) =>
                    row.aircraft.registration &&
                    row.aircraft_UUID === first.aircraft_UUID,
            ),
        );
        assert.deepEqual(
            await call<History[]>(
                "GET",
                `/aircraft/${other.aircraft_UUID}/status-history`,
                200,
                admin,
            ),
            [],
        );
        // There are deliberately no history-write endpoints, even for admins.
        await call("POST", history, 404, admin, {});
        await call("PATCH", `${history}/${entry.history_UUID}`, 404, admin, {});
        await call("DELETE", `${history}/${entry.history_UUID}`, 404, admin);
        await call(
            "PATCH",
            `${history}/${entry.history_UUID}`,
            403,
            viewer,
            {},
        );
        await call("DELETE", `${history}/${entry.history_UUID}`, 403, viewer);
        assert.deepEqual(
            await call<History[]>("GET", history, 200, admin),
            final,
        );
        const testDb = new Client({ connectionString: testUrl.toString() });
        await testDb.connect();
        try {
            const result = await testDb.query<{ count: number }>(
                'SELECT COUNT(*)::int AS count FROM "aircraft_status_history" WHERE "aircraft_UUID" = $1',
                [first.aircraft_UUID],
            );
            assert.equal(result.rows[0].count, 2);
            const audit = await testDb.query<{ count: number }>(
                'SELECT COUNT(*)::int AS count FROM "audit_event" WHERE "record_type" = $1 AND "record_id" = $2 AND "action" = $3',
                ["Aircraft", first.aircraft_UUID, "STATUS_CHANGE"],
            );
            assert.equal(audit.rows[0].count, 2);
        } finally {
            await testDb.end();
        }
        console.log("\nAll AIR-03 integration checks passed.");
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
