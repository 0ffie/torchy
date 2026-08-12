import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { z } from "zod";
import { db } from "@workspace/db";
import { users, refreshTokens } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";
import { AuthUser } from "../middleware/requireAuth";

const router = Router();

function getSecret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET not set");
  return s;
}

function signAccess(user: AuthUser): string {
  return jwt.sign(user, getSecret(), { expiresIn: "15m" });
}

async function issueRefreshToken(userId: number): Promise<string> {
  const token = crypto.randomBytes(40).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(refreshTokens).values({ userId, tokenHash, expiresAt });
  return token;
}

const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: z.enum(["customer", "business"]).default("customer"),
});

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const ForgotSchema = z.object({
  email: z.string().email(),
});

const ResetSchema = z.object({
  resetToken: z.string().min(1),
  newPassword: z.string().min(8),
});

router.post("/auth/register", async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const { email, password, name, role } = parsed.data;

  try {
    const existing = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [user] = await db.insert(users).values({
      email: email.toLowerCase(),
      passwordHash,
      name,
      role,
    }).returning();

    const authUser: AuthUser = { id: user!.id, email: user!.email, role: user!.role as "customer" | "business", name: user!.name };
    const accessToken = signAccess(authUser);
    const refreshToken = await issueRefreshToken(user!.id);

    req.log.info({ userId: user!.id, role }, "New user registered");
    res.status(201).json({ accessToken, refreshToken, user: authUser });
  } catch (err) {
    req.log.error({ err }, "Registration failed");
    res.status(500).json({ error: "Registration failed. Please try again." });
  }
});

router.post("/auth/login", async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }

  const { email, password } = parsed.data;

  try {
    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
    if (!user) {
      // Use a distinct 404 so the client can show a precise message without guessing
      res.status(404).json({ error: "No account found with this email address." });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Incorrect password. Please try again." });
      return;
    }

    const authUser: AuthUser = { id: user.id, email: user.email, role: user.role as "customer" | "business", name: user.name };
    const accessToken = signAccess(authUser);
    const refreshToken = await issueRefreshToken(user.id);

    req.log.info({ userId: user.id }, "User logged in");
    res.json({ accessToken, refreshToken, user: authUser });
  } catch (err) {
    req.log.error({ err }, "Login failed");
    res.status(500).json({ error: "Login failed. Please try again." });
  }
});

router.post("/auth/refresh", async (req, res) => {
  const parsed = RefreshSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "refreshToken required" });
    return;
  }

  const tokenHash = crypto.createHash("sha256").update(parsed.data.refreshToken).digest("hex");
  const now = new Date();

  const [stored] = await db.select().from(refreshTokens)
    .where(and(eq(refreshTokens.tokenHash, tokenHash), gt(refreshTokens.expiresAt, now)))
    .limit(1);

  if (!stored) {
    res.status(401).json({ error: "Invalid or expired refresh token" });
    return;
  }

  const [user] = await db.select().from(users).where(eq(users.id, stored.userId)).limit(1);
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));

  const authUser: AuthUser = { id: user.id, email: user.email, role: user.role as "customer" | "business", name: user.name };
  const accessToken = signAccess(authUser);
  const newRefreshToken = await issueRefreshToken(user.id);

  res.json({ accessToken, refreshToken: newRefreshToken, user: authUser });
});

router.post("/auth/logout", async (req, res) => {
  const parsed = RefreshSchema.safeParse(req.body);
  if (parsed.success) {
    const tokenHash = crypto.createHash("sha256").update(parsed.data.refreshToken).digest("hex");
    await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
  }
  res.json({ ok: true });
});

router.post("/auth/forgot-password", async (req, res) => {
  const parsed = ForgotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email required" });
    return;
  }

  const [user] = await db.select({ id: users.id }).from(users)
    .where(eq(users.email, parsed.data.email.toLowerCase())).limit(1);

  if (!user) {
    res.json({ message: "If that email exists, a reset link was sent" });
    return;
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const resetTokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
  const resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await db.update(users)
    .set({ resetTokenHash, resetTokenExpiresAt })
    .where(eq(users.id, user.id));

  res.json({ message: "If that email exists, a reset link was sent", resetToken });
});

router.post("/auth/reset-password", async (req, res) => {
  const parsed = ResetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "resetToken and newPassword required" });
    return;
  }

  const { resetToken, newPassword } = parsed.data;
  const resetTokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
  const now = new Date();

  const [user] = await db.select().from(users)
    .where(and(eq(users.resetTokenHash, resetTokenHash), gt(users.resetTokenExpiresAt!, now)))
    .limit(1);

  if (!user) {
    res.status(400).json({ error: "Invalid or expired reset token" });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await db.update(users)
    .set({ passwordHash, resetTokenHash: null, resetTokenExpiresAt: null })
    .where(eq(users.id, user.id));

  await db.delete(refreshTokens).where(eq(refreshTokens.userId, user.id));

  res.json({ message: "Password updated successfully" });
});

export default router;
