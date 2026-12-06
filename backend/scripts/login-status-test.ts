import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Run against a local, seeded test backend. No accounts are modified.
async function main() {
    const api = process.env.API_URL;
    const password = process.env.SEED_DEFAULT_PASSWORD;
    assert.ok(api, "Set API_URL to the isolated local test API.");
    assert.ok(password, "SEED_DEFAULT_PASSWORD must be set.");
    const origin = new URL(api);
    assert.ok(
        ["localhost", "127.0.0.1"].includes(origin.hostname),
        "Only a local API is allowed.",
    );
    const inactive = "daniel.mendoza";
    const wrong = randomUUID();
    assert.notEqual(wrong, password);
    async function attempt(
        username: string,
        secret: string,
        status: number,
        message: string,
    ) {
        const response = await fetch(new URL("/api/auth/login", origin), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password: secret }),
        });
        const body = await response.json();
        assert.equal(response.status, status);
        assert.equal(body.message, message);
        assert.equal(body.token, undefined);
        assert.equal(body.user, undefined);
    }
    await attempt(inactive, wrong, 401, "Invalid username or password");
    await attempt(
        "unknown-" + randomUUID(),
        wrong,
        401,
        "Invalid username or password",
    );
    await attempt(
        inactive,
        password,
        403,
        "This account is not active. Contact an administrator.",
    );
    const probe = async (payload: unknown, forwarded?: string) =>
        fetch(new URL("/api/auth/login", origin), {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(forwarded ? { "X-Forwarded-For": forwarded } : {}),
            },
            body: JSON.stringify(payload),
        });
    for (const payload of [
        { username: "x".repeat(201), password: wrong },
        { username: inactive, password: "x".repeat(1025) },
        { username: inactive, password: wrong, unexpected: true },
    ]) {
        const response = await probe(payload);
        assert.equal(response.status, 400);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const body = await response.json();
        assert.equal(body.token, undefined);
        assert.equal(body.user, undefined);
    }
    const username = "throttle-" + randomUUID();
    for (let i = 0; i < 8; i++) {
        const response = await probe({ username, password: wrong });
        assert.equal(response.status, 401);
    }
    const blocked = await probe(
        { username: username.toUpperCase(), password: wrong },
        "198.51.100.7",
    );
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    assert.equal(blocked.headers.get("cache-control"), "no-store");
    const blockedBody = await blocked.json();
    assert.equal(blockedBody.token, undefined);
    assert.equal(blockedBody.user, undefined);
    const unrelated = await probe({
        username: "other-" + randomUUID(),
        password: wrong,
    });
    assert.equal(unrelated.status, 401);
    console.log(
        "Login status and hardening: credential privacy, input limits, no-store, throttling and forwarded-header checks passed.",
    );
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
