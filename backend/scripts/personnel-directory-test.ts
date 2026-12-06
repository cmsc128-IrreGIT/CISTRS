// PER-03 integration test. Run from backend: npx tsx scripts/personnel-directory-test.ts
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

type Me = { emp_UUID: string; features: string[] };
type Staff = {
    emp_UUID: string;
    emp_number: string;
    f_name: string;
    l_name: string;
    position?: { position_name: string };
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
    const database = `cistrs_per03_test_${randomUUID().replaceAll("-", "")}`;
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
        const manager = await login("marissa.santos");
        const pilot = await login("angela.cruz");
        const quality = await login("patricia.flores");
        const inventory = await login("joshua.garcia");
        const mechanic = await login("ramon.villanueva");
        const pilotMe = await call<Me>("GET", "/auth/me", 200, pilot);
        const managerMe = await call<Me>("GET", "/auth/me", 200, manager);
        const qualityMe = await call<Me>("GET", "/auth/me", 200, quality);
        assert.ok(qualityMe.features.includes("Personnel"));
        assert.ok(pilotMe.features.includes("Availability"));
        assert.ok(managerMe.features.includes("Availability"));
        const directory = "/personnel/directory";
        const lookup = "/personnel/staff-lookup";
        const roster = "/personnel/recordable-staff";
        for (const endpoint of [directory, lookup, roster]) {
            await call("GET", endpoint, 401);
        }
        // All authenticated accounts may browse basic work information, but private
        // employee profiles, documents and writes remain administrator-only.
        for (const token of [
            admin,
            quality,
            pilot,
            manager,
            inventory,
            mechanic,
        ]) {
            const employees = await call<Staff[]>("GET", directory, 200, token);
            assert.ok(employees.length > 1);
            assert.ok(
                employees.some((row) => row.emp_UUID === pilotMe.emp_UUID),
            );
            for (const row of employees) {
                for (const field of [
                    "contacts",
                    "date_of_birth",
                    "blood_type",
                    "licenses",
                    "documents",
                    "photo",
                ]) {
                    assert.ok(!(field in row), `Directory leaked ${field}`);
                }
            }
            await call("GET", directory + "?category=Pilot", 200, token);
        }
        await call("GET", "/personnel/employees", 200, admin);
        for (const token of [quality, pilot, manager, inventory, mechanic]) {
            await call("GET", "/personnel/employees", 403, token);
            await call(
                "GET",
                `/personnel/employees/${pilotMe.emp_UUID}`,
                403,
                token,
            );
            await call(
                "GET",
                `/personnel/employees/${pilotMe.emp_UUID}/licenses`,
                403,
                token,
            );
            await call(
                "GET",
                `/personnel/documents?emp_UUID=${pilotMe.emp_UUID}`,
                403,
                token,
            );
            await call(
                "PATCH",
                `/personnel/employees/${pilotMe.emp_UUID}`,
                403,
                token,
                { department: "Not authorized" },
            );
        }
        // My Profile remains separate from the administrator-only Directory detail page.
        await call(
            "GET",
            `/personnel/employees/${qualityMe.emp_UUID}`,
            200,
            quality,
        ); // Logbook crew/fuel and maintenance assignment can use a minimal lookup.
        for (const token of [admin, quality, pilot, mechanic]) {
            const employees = await call<Staff[]>("GET", lookup, 200, token);
            assert.ok(employees.length > 1);
            for (const row of employees) {
                assert.ok(
                    row.emp_UUID && row.emp_number && row.f_name && row.l_name,
                );
                for (const field of [
                    "department",
                    "base",
                    "contacts",
                    "date_of_birth",
                    "blood_type",
                    "licenses",
                    "documents",
                ]) {
                    assert.ok(!(field in row), `Lookup leaked ${field}`);
                }
            }
        }
        await call("GET", lookup, 403, inventory);
        await call("GET", lookup, 403, manager);
        // Availability-only employees can still record their own availability.
        for (const [token, actor] of [
            [pilot, pilotMe],
            [manager, managerMe],
        ] as const) {
            const own = await call<Staff[]>("GET", roster, 200, token);
            assert.deepEqual(
                own.map((row) => row.emp_UUID),
                [actor.emp_UUID],
            );
            const attemptedOverride = await call<Staff[]>(
                "GET",
                `${roster}?emp_UUID=${qualityMe.emp_UUID}`,
                200,
                token,
            );
            assert.deepEqual(
                attemptedOverride.map((row) => row.emp_UUID),
                [actor.emp_UUID],
            );
            await call("GET", "/personnel/availability", 200, token);
        }
        const all = await call<Staff[]>("GET", roster, 200, admin);
        assert.ok(all.length > 1);
        assert.ok(all.some((row) => row.emp_UUID === pilotMe.emp_UUID));
        // All active staff can record; the server ignores caller-supplied roster IDs.
        for (const token of [quality, inventory, mechanic]) {
            const actor = await call<Me>("GET", "/auth/me", 200, token);
            assert.ok(actor.features.includes("Availability"));
            const ownRoster = await call<Staff[]>(
                "GET",
                `${roster}?emp_UUID=${pilotMe.emp_UUID}`,
                200,
                token,
            );
            assert.deepEqual(
                ownRoster.map((row) => row.emp_UUID),
                [actor.emp_UUID],
            );
            await call("GET", "/personnel/availability", 200, token);
        }
        // Read-only views are independent of the administrative Personnel router.
        const view = "/personnel/record-view";
        const own = await call<{
            emp_UUID: string;
            date_of_birth?: string;
            training_records: unknown[];
            medical_records: unknown[];
        }>("GET", `${view}/${pilotMe.emp_UUID}`, 200, pilot);
        assert.equal(own.emp_UUID, pilotMe.emp_UUID);
        assert.ok(own.date_of_birth);
        assert.ok(
            Array.isArray(own.training_records) &&
                Array.isArray(own.medical_records),
        );
        await call("GET", `${view}/${pilotMe.emp_UUID}`, 401);
        const basic = await call<Record<string, unknown>>(
            "GET",
            `${view}/${managerMe.emp_UUID}`,
            200,
            pilot,
        );
        assert.equal(basic.emp_UUID, managerMe.emp_UUID);
        const allowedBasic = new Set([
            "emp_UUID",
            "emp_number",
            "f_name",
            "m_name",
            "l_name",
            "suffix",
            "position",
            "personnel_category",
            "department",
            "base",
            "photo",
        ]);
        assert.ok(
            Object.keys(basic).every((key) => allowedBasic.has(key)),
            "Basic view returned private fields",
        );
        const professional = await call<Record<string, unknown>>(
            "GET",
            `${view}/${pilotMe.emp_UUID}`,
            200,
            quality,
        );
        assert.ok(
            Array.isArray(professional.licenses) &&
                Array.isArray(professional.training_records),
        );
        for (const field of [
            "date_of_birth",
            "sex",
            "blood_type",
            "contacts",
            "medical_records",
            "documents",
            "remarks",
        ]) {
            assert.ok(
                !(field in professional),
                `Professional view leaked ${field}`,
            );
        }
        for (const [token, actor] of [
            [manager, managerMe],
            [quality, qualityMe],
        ] as const) {
            const record = await call<{ emp_UUID: string }>(
                "GET",
                `${view}/${actor.emp_UUID}`,
                200,
                token,
            );
            assert.equal(record.emp_UUID, actor.emp_UUID);
        }
        const inventoryMe = await call<Me>("GET", "/auth/me", 200, inventory);
        const mechanicMe = await call<Me>("GET", "/auth/me", 200, mechanic);
        await call("GET", `${view}/${inventoryMe.emp_UUID}`, 200, inventory);
        await call("GET", `${view}/${mechanicMe.emp_UUID}`, 200, mechanic);
        await call("GET", `${view}/${pilotMe.emp_UUID}`, 200, admin);
        await call("GET", `${view}/${pilotMe.emp_UUID}/documents`, 401);
        await call("GET", `${view}/${pilotMe.emp_UUID}/documents`, 200, pilot);
        await call(
            "GET",
            `${view}/${pilotMe.emp_UUID}/documents`,
            403,
            quality,
        );
        await call(
            "GET",
            `${view}/${managerMe.emp_UUID}/documents`,
            403,
            pilot,
        );
        await call("PATCH", `${view}/${pilotMe.emp_UUID}`, 404, pilot, {
            department: "Unauthorized",
        });
        const otherDoc = await call<{ document_UUID: string }>(
            "POST",
            "/personnel/documents",
            201,
            admin,
            {
                emp_UUID: managerMe.emp_UUID,
                kind: "Company ID",
                name: "Directory isolation test",
                date_issued: "2026-12-01",
            },
        );
        const documents = await call<{ emp_UUID: string }[]>(
            "GET",
            `${view}/${pilotMe.emp_UUID}/documents?emp_UUID=${managerMe.emp_UUID}`,
            200,
            pilot,
        );
        assert.ok(documents.every((doc) => doc.emp_UUID === pilotMe.emp_UUID));
        await call(
            "GET",
            `${view}/${pilotMe.emp_UUID}/documents/${otherDoc.document_UUID}/file`,
            403,
            pilot,
        );
        await call(
            "GET",
            `${view}/${managerMe.emp_UUID}/documents/${otherDoc.document_UUID}/file`,
            403,
            quality,
        );
        await call(
            "GET",
            `${view}/${managerMe.emp_UUID}/documents/${otherDoc.document_UUID}/file`,
            404,
            manager,
        );
        // Exercise the real uploaded-file route; clean up its physical file even on failure.
        const form = new FormData();
        form.set("emp_UUID", pilotMe.emp_UUID);
        form.set("kind", "Company ID");
        form.set("name", "Owned file test");
        form.set("date_issued", "2026-12-01");
        form.set(
            "file",
            new Blob(["private test file"], { type: "text/plain" }),
            "owned.txt",
        );
        const upload = await fetch(`${api}/personnel/documents/upload`, {
            method: "POST",
            headers: { Authorization: `Bearer ${admin}` },
            body: form,
        });
        assert.equal(upload.status, 201, "Could not upload test document");
        const uploaded = (await upload.json()) as { document_UUID: string };
        try {
            const list = await call<
                { emp_UUID: string; document_UUID: string }[]
            >(
                "GET",
                `${view}/${pilotMe.emp_UUID}/documents?emp_UUID=${managerMe.emp_UUID}`,
                200,
                pilot,
            );
            assert.ok(
                list.some(
                    (doc) => doc.document_UUID === uploaded.document_UUID,
                ),
            );
            assert.ok(list.every((doc) => doc.emp_UUID === pilotMe.emp_UUID));
            await call(
                "GET",
                `${view}/${pilotMe.emp_UUID}/documents/${uploaded.document_UUID}/file`,
                401,
            );
            const file = await fetch(
                `${api}${view}/${pilotMe.emp_UUID}/documents/${uploaded.document_UUID}/file`,
                { headers: { Authorization: `Bearer ${pilot}` } },
            );
            assert.equal(file.status, 200);
            assert.equal(await file.text(), "private test file");
            await call(
                "GET",
                `${view}/${pilotMe.emp_UUID}/documents/${uploaded.document_UUID}/file`,
                403,
                quality,
            );
            await call(
                "GET",
                `${view}/${managerMe.emp_UUID}/documents/${uploaded.document_UUID}/file`,
                403,
                manager,
            );
        } finally {
            await call(
                "DELETE",
                `/personnel/documents/${uploaded.document_UUID}`,
                200,
                admin,
            );
        }
        // Profile images are shared only in scoped read-only details. The test database is isolated.
        // Refuse to replace a seeded image: its physical file could belong to a development fixture.
        const photoPath = `/personnel/employees/${pilotMe.emp_UUID}/photo`;
        const beforePhoto = await call<{ photo?: string | null }>(
            "GET",
            `${view}/${pilotMe.emp_UUID}`,
            200,
            pilot,
        );
        assert.equal(
            beforePhoto.photo ?? null,
            null,
            "Expected a photo-free isolated test employee",
        );
        const noPhoto = await call<{ photo?: string | null }>(
            "GET",
            `${view}/${pilotMe.emp_UUID}`,
            200,
            manager,
        );
        assert.equal(noPhoto.photo ?? null, null);
        const photoForm = new FormData();
        const png = new Uint8Array(
            Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xkAAAAASUVORK5CYII=",
                "base64",
            ),
        );
        photoForm.set(
            "photo",
            new Blob([png], { type: "image/png" }),
            "test-profile.png",
        );
        const photoUpload = await fetch(`${api}${photoPath}`, {
            method: "PUT",
            headers: { Authorization: `Bearer ${admin}` },
            body: photoForm,
        });
        assert.equal(photoUpload.status, 200, "Admin photo upload failed");
        try {
            for (const token of [pilot, manager, quality]) {
                const record = await call<{ photo?: string | null }>(
                    "GET",
                    `${view}/${pilotMe.emp_UUID}`,
                    200,
                    token,
                );
                assert.ok(
                    record.photo?.startsWith("/api/profile/photos/file/"),
                    "Expected signed uploaded photo URL",
                );
                const image = await fetch(`${api.slice(0, -4)}${record.photo}`);
                assert.equal(
                    image.status,
                    200,
                    "Expected the signed image to load",
                );
                assert.ok(
                    (image.headers.get("content-type") ?? "").includes(
                        "image/png",
                    ),
                );
            }
            const shared = await call<Record<string, unknown>[]>(
                "GET",
                "/personnel/directory",
                200,
                manager,
            );
            assert.ok(
                shared.every((row) => !("photo" in row)),
                "Directory list must not expose photos",
            );
            await call("DELETE", photoPath, 403, manager);
        } finally {
            await call("DELETE", photoPath, 200, admin);
        }
        const afterPhoto = await call<{ photo?: string | null }>(
            "GET",
            `${view}/${pilotMe.emp_UUID}`,
            200,
            manager,
        );
        assert.equal(
            afterPhoto.photo ?? null,
            null,
            "Removed photo should no longer be returned",
        );
        console.log(
            "PASS owned and professional record views, document scope and file access",
        );
        console.log("PASS optional profile photos in read-only detail views");
        console.log("\nAll PER-03 integration checks passed.");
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
