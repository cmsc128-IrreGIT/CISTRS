import assert from "node:assert/strict";
import { createLoginLimiter } from "../src/lib/loginLimiter.js";

let time = 0;
const limiter = createLoginLimiter({
    now: () => time,
    windowMs: 60_000,
    ipLimit: 3,
    identityLimit: 2,
    capacity: 2,
});
const first = limiter.reserveIdentity("ip-a", " Pilot.One ");
assert.ok(first.allowed);
assert.ok(limiter.reserveIdentity("ip-a", "PILOT.ONE").allowed);
assert.deepEqual(limiter.reserveIdentity("ip-a", "pilot.one"), {
    allowed: false,
    retryAfter: 60,
});
first.release();
first.release(); // Idempotent: cannot release another request's reservation.
assert.ok(limiter.reserveIdentity("ip-a", "pilot.one").allowed);
assert.equal(limiter.reserveIdentity("ip-a", "pilot.one").allowed, false);
assert.ok(limiter.reserveIdentity("ip-b", "pilot.one").allowed);
assert.equal(limiter.reserveIdentity("ip-c", "another").allowed, false); // Capacity bound.
assert.ok(limiter.reserveIp("ip-a").allowed);
assert.ok(limiter.reserveIp("ip-a").allowed);
assert.ok(limiter.reserveIp("ip-a").allowed);
assert.equal(limiter.reserveIp("ip-a").allowed, false);
assert.ok(limiter.reserveIp("ip-b").allowed);
assert.equal(limiter.reserveIp("ip-c").allowed, false);
time = 60_000;
assert.ok(limiter.reserveIp("ip-a").allowed);
assert.ok(limiter.reserveIdentity("ip-c", "another").allowed);
assert.ok(limiter.reserveIdentity("ip-a", "pilot.one").allowed);
console.log(
    "Login limiter: normalization, reservation, release, IP limits, capacity and expiration passed.",
);
