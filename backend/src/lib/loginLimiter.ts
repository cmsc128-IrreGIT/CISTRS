type Bucket = { count: number; expiresAt: number };
type Permit =
    | { allowed: true; release: () => void }
    | { allowed: false; retryAfter: number };

// Fixed-window counters; lazy expiration and a hard capacity bound prevent
// unbounded storage when clients supply many distinct usernames or IPs.
function createWindow(
    limit: number,
    windowMs: number,
    capacity: number,
    now: () => number,
) {
    const buckets = new Map<string, Bucket>();
    let nextSweep = 0;
    return (key: string): Permit => {
        const time = now();
        if (time >= nextSweep) {
            for (const [id, bucket] of buckets) {
                if (bucket.expiresAt <= time) buckets.delete(id);
            }
            nextSweep = time + windowMs;
        }
        let bucket = buckets.get(key);
        if (bucket && bucket.expiresAt <= time) {
            buckets.delete(key);
            bucket = undefined;
        }
        if (!bucket) {
            if (buckets.size >= capacity) {
                return {
                    allowed: false,
                    retryAfter: Math.max(1, Math.ceil(windowMs / 1000)),
                };
            }
            bucket = { count: 0, expiresAt: time + windowMs };
            buckets.set(key, bucket);
        }
        if (bucket.count >= limit) {
            return {
                allowed: false,
                retryAfter: Math.max(
                    1,
                    Math.ceil((bucket.expiresAt - time) / 1000),
                ),
            };
        }
        // Reserve before awaiting the password check, not after it.
        bucket.count++;
        const reserved = bucket;
        let released = false;
        return {
            allowed: true,
            release: () => {
                if (released) return;
                released = true;
                if (buckets.get(key) !== reserved) return;
                reserved.count--;
                if (reserved.count === 0) buckets.delete(key);
            },
        };
    };
}

// Single-process limits, not persistent account lockouts. Successful requests
// release the identity reservation but still count towards the IP request budget.
export function createLoginLimiter({
    now = Date.now,
    windowMs = 60_000,
    ipLimit = 60,
    identityLimit = 8,
    capacity = 10_000,
} = {}) {
    const ipWindow = createWindow(ipLimit, windowMs, capacity, now);
    const identityWindow = createWindow(identityLimit, windowMs, capacity, now);
    return {
        reserveIp: (ip: string) => ipWindow(ip),
        reserveIdentity: (ip: string, username: string) =>
            identityWindow(JSON.stringify([ip, username.trim().toLowerCase()])),
    };
}
