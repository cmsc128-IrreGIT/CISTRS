import { Router } from "express";
import { z } from "zod";
import { parseOrThrow } from "../lib/validate.js";
import { isRevoked, revokeToken } from "../lib/tokenBlacklist.js";
import { requireAuth } from "../middleware/auth.js";
import { login, verifyToken } from "../services/auth.service.js";

export const authRouter = Router();

const loginSchema = z.object({
    username: z.string().trim().min(1, "Username is required"),
    password: z.string().min(1, "Password is required"),
});

// POST /api/auth/login   body: { username, password }
authRouter.post("/login", async (req, res, next) => {
    try {
        const { username, password } = parseOrThrow(loginSchema, req.body);
        res.json(await login(username, password));
    } catch (error) {
        next(error);
    }
});

// GET /api/auth/me   header: Authorization: Bearer <token>
authRouter.get("/me", requireAuth, (req, res) => {
    const { account_UUID, emp_UUID, username, full_name, position, features } =
        req.user!;
    res.json({
        account_UUID,
        emp_UUID,
        username,
        full_name,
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
