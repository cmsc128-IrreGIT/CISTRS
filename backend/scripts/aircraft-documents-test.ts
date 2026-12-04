// AIR-05 integration test. Run from backend: npx tsx scripts/aircraft-documents-test.ts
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
type RecentDocumentActivity = {
    audit_UUID: string;
    document_UUID: string;
    aircraft_UUID: string;
    registration: string;
    action: "CREATE" | "UPDATE" | "DELETE";
    actor_username: string;
    actor_name: string;
    changed_at: string;
};
type DocumentRecord = {
    document_UUID: string;
    aircraft_UUID: string;
    name: string;
    document_type: string;
    reference: string | null;
    date_issued: string | null;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    uploaded_by: string;
};
type Me = { emp_UUID: string; features: string[] };

// A small valid PDF, with offsets generated for its cross-reference table.
function samplePdf() {
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>",
    ];
    let pdf = "%PDF-1.4\n";
    const offsets: number[] = [];
    for (const [index, object] of objects.entries()) {
        offsets.push(Buffer.byteLength(pdf));
        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    }
    const xref = Buffer.byteLength(pdf);
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets)
        pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return pdf;
}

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
    const database = `cistrs_air05_test_${randomUUID().replaceAll("-", "")}`;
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
        async function multipart<T = unknown>(
            method: string,
            path: string,
            expected: number,
            token: string | undefined,
            body: FormData,
        ): Promise<T> {
            const response = await fetch(`${api}${path}`, {
                method,
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body,
                signal: AbortSignal.timeout(20000),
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
        function form(
            fields: Record<string, string>,
            file?: Blob,
            filename = "certificate.pdf",
        ) {
            const data = new FormData();
            for (const [key, value] of Object.entries(fields))
                data.set(key, value);
            if (file) data.set("file", file, filename);
            return data;
        }
        async function download(
            path: string,
            token: string,
            expected: Uint8Array,
            mime: string,
            filename: string,
        ) {
            const response = await fetch(`${api}${path}`, {
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(10000),
            });
            assert.equal(response.status, 200);
            assert.equal(response.headers.get("content-type"), mime);
            assert.match(
                response.headers.get("content-disposition") ?? "",
                /^attachment;/,
            );
            assert.ok(
                response.headers.get("content-disposition")?.includes(filename),
            );
            assert.equal(
                response.headers.get("x-content-type-options"),
                "nosniff",
            );
            assert.match(
                response.headers.get("cache-control") ?? "",
                /no-store/,
            );
            assert.deepEqual(
                Buffer.from(await response.arrayBuffer()),
                Buffer.from(expected),
            );
            console.log(
                `PASS GET ${path} -> 200 (file bytes and headers verified)`,
            );
        }
        const admin = await login("adrian.reyes");
        const manager = await login("marissa.santos");
        const forbidden = await login("angela.cruz");
        const adminMe = await call<Me>("GET", "/auth/me", 200, admin);
        const managerMe = await call<Me>("GET", "/auth/me", 200, manager);
        const forbiddenMe = await call<Me>("GET", "/auth/me", 200, forbidden);
        assert.ok(adminMe.features.includes("Aircraft"));
        assert.ok(managerMe.features.includes("Aircraft"));
        assert.ok(!forbiddenMe.features.includes("Aircraft"));
        const aircraft = await call<Aircraft[]>("GET", "/aircraft", 200, admin);
        assert.ok(
            aircraft.length >= 2,
            "At least two seeded aircraft are required",
        );
        const [first, other] = aircraft;
        const activityPath = "/aircraft/documents/activity";
        await call("GET", activityPath, 401);
        await call("GET", activityPath, 403, forbidden);
        assert.deepEqual(
            await call<RecentDocumentActivity[]>(
                "GET",
                activityPath,
                200,
                manager,
            ),
            [],
        );
        const base = `/aircraft/${first.aircraft_UUID}/documents`;
        const otherBase = `/aircraft/${other.aircraft_UUID}/documents`;
        const pdfText = samplePdf();
        const pdf = new Blob([pdfText], { type: "application/pdf" });
        const fields = {
            name: "Registration certificate",
            document_type: "Certificate of Registration",
            reference: "REG-001",
            date_issued: "2026-11-30",
        };
        await call("GET", base, 401);
        await call("GET", base, 403, forbidden);
        await multipart("POST", base, 401, undefined, form(fields, pdf));
        await multipart("POST", base, 403, forbidden, form(fields, pdf));
        await call("GET", `/aircraft/${randomUUID()}/documents`, 404, admin);
        assert.deepEqual(
            await call<DocumentRecord[]>("GET", base, 200, manager),
            [],
        );
        // Invalid inputs must not create a document or an audit event.
        await multipart("POST", base, 400, admin, form(fields));
        await multipart(
            "POST",
            base,
            400,
            admin,
            form({ ...fields, name: "  " }, pdf),
        );
        await multipart(
            "POST",
            base,
            400,
            admin,
            form({ ...fields, document_type: "" }, pdf),
        );
        await multipart(
            "POST",
            base,
            400,
            admin,
            form({ ...fields, date_issued: "2026-02-30" }, pdf),
        );
        await multipart(
            "POST",
            base,
            400,
            admin,
            form(
                fields,
                new Blob(["invalid"], { type: "text/plain" }),
                "invalid.txt",
            ),
        );
        await multipart(
            "POST",
            base,
            400,
            admin,
            form(fields, new Blob(["not a PDF"], { type: "application/pdf" })),
        );
        await multipart(
            "POST",
            base,
            400,
            admin,
            form(fields, new Blob([], { type: "application/pdf" })),
        );
        const oversized = new Blob(
            [pdfText, new Uint8Array(10 * 1024 * 1024)],
            { type: "application/pdf" },
        );
        await multipart("POST", base, 400, admin, form(fields, oversized));
        await multipart(
            "POST",
            `/aircraft/${randomUUID()}/documents`,
            404,
            admin,
            form(fields, pdf),
        );
        assert.deepEqual(
            await call<DocumentRecord[]>("GET", base, 200, admin),
            [],
        );
        const record = await multipart<DocumentRecord>(
            "POST",
            base,
            201,
            admin,
            form(fields, pdf),
        );
        assert.equal(record.aircraft_UUID, first.aircraft_UUID);
        assert.equal(record.name, fields.name);
        assert.equal(record.document_type, fields.document_type);
        assert.equal(record.reference, fields.reference);
        assert.equal(record.date_issued?.slice(0, 10), fields.date_issued);
        assert.equal(record.original_name, "certificate.pdf");
        assert.equal(record.mime_type, "application/pdf");
        assert.equal(record.size_bytes, pdf.size);
        assert.equal(record.uploaded_by, adminMe.emp_UUID);
        assert.ok(!("file_data" in record));
        const document = `${base}/${record.document_UUID}`;
        const file = `${document}/file`;
        assert.deepEqual(
            await call<DocumentRecord[]>("GET", base, 200, manager),
            [record],
        );
        assert.deepEqual(
            await call<DocumentRecord>("GET", document, 200, manager),
            record,
        );
        assert.deepEqual(
            await call<DocumentRecord[]>("GET", otherBase, 200, admin),
            [],
        );
        await call("GET", `${otherBase}/${record.document_UUID}`, 404, admin);
        await call(
            "GET",
            `${otherBase}/${record.document_UUID}/file`,
            404,
            admin,
        );
        await call(
            "PATCH",
            `${otherBase}/${record.document_UUID}`,
            404,
            admin,
            { name: "Wrong aircraft" },
        );
        await call(
            "DELETE",
            `${otherBase}/${record.document_UUID}`,
            404,
            admin,
        );
        await call("GET", document, 403, forbidden);
        await call("GET", file, 401);
        await call("GET", file, 403, forbidden);
        await call("PATCH", document, 403, forbidden, { name: "Unauthorized" });
        await call("DELETE", document, 403, forbidden);
        await download(
            file,
            manager,
            Buffer.from(pdfText),
            "application/pdf",
            "certificate.pdf",
        );
        // An Aircraft-enabled user without a new management feature can update it.
        const edited = await call<DocumentRecord>(
            "PATCH",
            document,
            200,
            manager,
            { name: "Updated registration", reference: "", date_issued: null },
        );
        assert.equal(edited.name, "Updated registration");
        assert.equal(edited.reference, null);
        assert.equal(edited.date_issued, null);
        assert.equal(edited.uploaded_by, adminMe.emp_UUID);
        await download(
            file,
            admin,
            Buffer.from(pdfText),
            "application/pdf",
            "certificate.pdf",
        );
        await multipart(
            "PATCH",
            document,
            400,
            manager,
            form({}, new Blob(["fake"], { type: "image/png" }), "fake.png"),
        );
        await call("PATCH", document, 400, manager, {});
        assert.deepEqual(
            await call<DocumentRecord>("GET", document, 200, admin),
            edited,
        );
        // A real 1x1 PNG fixture for replacement.
        const pngBytes = Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII=",
            "base64",
        );
        const png = new Blob([new Uint8Array(pngBytes)], { type: "image/png" });
        const replacement = await multipart<DocumentRecord>(
            "PATCH",
            document,
            200,
            manager,
            form({ document_type: "Other" }, png, "replacement.png"),
        );
        assert.equal(replacement.document_UUID, record.document_UUID);
        assert.equal(replacement.name, edited.name);
        assert.equal(replacement.document_type, "Other");
        assert.equal(replacement.original_name, "replacement.png");
        assert.equal(replacement.mime_type, "image/png");
        assert.equal(replacement.size_bytes, png.size);
        assert.equal(replacement.uploaded_by, managerMe.emp_UUID);
        await download(file, admin, pngBytes, "image/png", "replacement.png");
        const liveActivity = await call<RecentDocumentActivity[]>(
            "GET",
            activityPath,
            200,
            admin,
        );
        assert.equal(liveActivity.length, 3);
        assert.deepEqual(
            liveActivity.map((row) => row.action),
            ["UPDATE", "UPDATE", "CREATE"],
        );
        assert.ok(
            liveActivity.every(
                (row) =>
                    row.aircraft_UUID === first.aircraft_UUID &&
                    row.document_UUID === record.document_UUID,
            ),
        );
        const testDb = new Client({ connectionString: testUrl.toString() });
        await testDb.connect();
        try {
            const stored = await testDb.query<{
                file_data: Buffer;
                aircraft_UUID: string;
            }>(
                'SELECT "file_data", "aircraft_UUID" FROM "aircraft_document" WHERE "document_UUID" = $1',
                [record.document_UUID],
            );
            assert.equal(stored.rowCount, 1);
            assert.equal(stored.rows[0].aircraft_UUID, first.aircraft_UUID);
            assert.deepEqual(stored.rows[0].file_data, pngBytes);
            assert.deepEqual(await call("DELETE", document, 200, manager), {
                deleted: true,
            });
            await call("GET", document, 404, admin);
            await call("GET", file, 404, admin);
            await call("DELETE", document, 404, admin);
            assert.deepEqual(
                await call<DocumentRecord[]>("GET", base, 200, admin),
                [],
            );
            const remaining = await testDb.query<{ count: number }>(
                'SELECT COUNT(*)::int AS count FROM "aircraft_document"',
            );
            assert.equal(remaining.rows[0].count, 0);
            // All four successful document events must survive record deletion.
            const activity = await call<RecentDocumentActivity[]>(
                "GET",
                activityPath,
                200,
                manager,
            );
            assert.equal(activity.length, 4);
            assert.deepEqual(
                activity.map((row) => row.action),
                ["DELETE", "UPDATE", "UPDATE", "CREATE"],
            );
            assert.deepEqual(
                activity.map((row) => row.actor_username),
                [
                    "marissa.santos",
                    "marissa.santos",
                    "marissa.santos",
                    "adrian.reyes",
                ],
            );
            assert.equal(
                new Set(activity.map((row) => row.audit_UUID)).size,
                4,
            );
            for (const row of activity) {
                assert.equal(row.document_UUID, record.document_UUID);
                assert.equal(row.aircraft_UUID, first.aircraft_UUID);
                assert.equal(row.registration, first.registration);
                assert.ok(row.actor_name);
                assert.ok(Number.isFinite(Date.parse(row.changed_at)));
                assert.ok(!("file_data" in row));
            }
            console.log(
                "PASS recent aircraft document activity survives deletion",
            );
            const audit = await testDb.query<{ action: string; count: number }>(
                'SELECT "action", COUNT(*)::int AS count FROM "audit_event" WHERE "record_type" = $1 AND "record_id" = $2 GROUP BY "action" ORDER BY "action"',
                ["AircraftDocument", record.document_UUID],
            );
            assert.deepEqual(audit.rows, [
                { action: "CREATE", count: 1 },
                { action: "DELETE", count: 1 },
                { action: "UPDATE", count: 2 },
            ]);
        } finally {
            await testDb.end();
        }
        console.log("\nAll AIR-05 integration checks passed.");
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
