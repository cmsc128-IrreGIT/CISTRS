import { Router } from "express";
import { z } from "zod";
import { parseOrThrow } from "../lib/validate.js";
import { HttpError } from "../lib/httpError.js";
import { createLoginLimiter } from "../lib/loginLimiter.js";
import { isRevoked, revokeToken } from "../lib/tokenBlacklist.js";
import { requireAuth } from "../middleware/auth.js";
import { login, verifyToken } from "../services/auth.service.js";

export const authRouter = Router();
const loginLimiter = createLoginLimiter();

// Authentication responses may contain account information or a session token.
authRouter.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});

const loginSchema = z
    .object({
        username: z
            .string()
            .trim()
            .min(1, "Username is required")
            .max(200, "Username must be 200 characters or fewer"),
        password: z
            .string()
            .min(1, "Password is required")
            .max(1024, "Password is too long"),
    })
    .strict();

// POST /api/auth/login   body: { username, password }
authRouter.post("/login", async (req, res, next) => {
    // Express's default trust-proxy setting is false. Do not read untrusted
    // X-Forwarded-For headers directly. Review trusted proxy settings at deployment.
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const throttle = (retryAfter: number) => {
        res.set("Retry-After", String(retryAfter));
        res.status(429).json({
            message: "Too many sign-in attempts. Wait a moment and try again.",
        });
    };
    const ipPermit = loginLimiter.reserveIp(ip);
    if (!ipPermit.allowed) {
        throttle(ipPermit.retryAfter);
        return;
    }
    let releaseIdentity: (() => void) | undefined;
    try {
        const { username, password } = parseOrThrow(loginSchema, req.body);
        const permit = loginLimiter.reserveIdentity(ip, username);
        if (!permit.allowed) {
            throttle(permit.retryAfter);
            return;
        }
        releaseIdentity = permit.release;
        const result = await login(username, password);
        releaseIdentity();
        res.json(result);
    } catch (error) {
        // Keep failed authentication attempts, including inactive accounts.
        // Do not penalize an identity for internal service failures.
        if (!(error instanceof HttpError && [401, 403].includes(error.status)))
            releaseIdentity?.();
        next(error);
    }
});

// GET /api/auth/me   header: Authorization: Bearer <token>
authRouter.get("/me", requireAuth, (req, res) => {
    const {
        account_UUID,
        emp_UUID,
        username,
        full_name,
        photo_url,
        position,
        features,
    } = req.user!;
    res.json({
        account_UUID,
        emp_UUID,
        username,
        full_name,
        photo_url: photo_url ?? null,
        position,
        features,
    });
});

// POST /api/auth/logout   header: Authorization: Bearer <token>
authRouter.post("/logout", (req, res) => {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
        res.status(401).json({ message: "Authentication required" });
        return;
    }

    let payload;
    try {
        payload = verifyToken(header.slice(7).trim());
    } catch {
        res.status(401).json({ message: "Invalid or expired token" });
        return;
    }

    if (!isRevoked(payload.jti)) revokeToken(payload.jti, payload.exp);
    res.json({ message: "Logged out successfully" });
});
