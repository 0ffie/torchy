import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { z } from "zod";
import { db, refreshTokens, users } from "@workspace/db";
import { and, eq, gt, inArray } from "drizzle-orm";
import { AuthUser } from "../middleware/requireAuth";
import { authRateLimit } from "../middleware/authRateLimit";

const router = Router();

type AuthErrorCode =
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_EMAIL_IN_USE"
  | "AUTH_INVALID_EMAIL"
  | "AUTH_WEAK_PASSWORD"
  | "AUTH_RATE_LIMITED"
  | "AUTH_SESSION_EXPIRED"
  | "AUTH_SERVER_ERROR"
  | "AUTH_INVALID_REQUEST";

const loginLimiter = authRateLimit({
  prefix: "login-account",
  windowMs: 15 * 60 * 1_000,
  maxFailures: 8,
  scope: "email",
});
const loginIpLimiter = authRateLimit({
  prefix: "login-ip",
  windowMs: 15 * 60 * 1_000,
  maxFailures: 30,
  scope: "ip",
});
const registerLimiter = authRateLimit({
  prefix: "register",
  windowMs: 60 * 60 * 1_000,
  maxFailures: 10,
});
const refreshLimiter = authRateLimit({
  prefix: "refresh",
  windowMs: 60 * 1_000,
  maxFailures: 30,
});
const passwordLimiter = authRateLimit({
  prefix: "password",
  windowMs: 15 * 60 * 1_000,
  maxFailures: 6,
  scope: "ip-email",
});

const dummyPasswordHashPromise = bcrypt.hash(
  crypto.randomBytes(24).toString("hex"),
  12,
);

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not set");
  return secret;
}

function signAccess(user: AuthUser): string {
  return jwt.sign(user, getSecret(), { expiresIn: "15m" });
}

function createRefreshToken() {
  const token = crypto.randomBytes(40).toString("hex");
  return {
    token,
    tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1_000),
  };
}

function deriveRetrySafeRefreshToken(presentedToken: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(`torchy-refresh-rotation:${presentedToken}`)
    .digest("hex");
}

async function issueRefreshToken(userId: number): Promise<string> {
  const refresh = createRefreshToken();
  await db.insert(refreshTokens).values({
    userId,
    tokenHash: refresh.tokenHash,
    expiresAt: refresh.expiresAt,
  });
  return refresh.token;
}

function sendAuthError(
  res: Parameters<Parameters<typeof router.post>[1]>[1],
  status: number,
  code: AuthErrorCode,
  error: string,
) {
  res.status(status).json({ code, error });
}

function registrationValidationCode(error: z.ZodError): AuthErrorCode {
  const firstPath = error.issues[0]?.path[0];
  if (firstPath === "email") return "AUTH_INVALID_EMAIL";
  if (firstPath === "password") return "AUTH_WEAK_PASSWORD";
  return "AUTH_INVALID_REQUEST";
}

function registrationValidationMessage(code: AuthErrorCode): string {
  if (code === "AUTH_INVALID_EMAIL") return "Enter a valid email address.";
  if (code === "AUTH_WEAK_PASSWORD") return "Choose a stronger password.";
  return "Check your details and try again.";
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof current !== "object" || current === null) return false;
    if ("code" in current && (current as { code?: string }).code === "23505") {
      return true;
    }
    current = "cause" in current ? (current as { cause?: unknown }).cause : null;
  }
  return false;
}

const RegisterSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  name: z.string().trim().min(1),
  role: z.enum(["customer", "business"]).default("customer"),
});

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const ForgotSchema = z.object({
  email: z.string().trim().email(),
});

const ResetSchema = z.object({
  resetToken: z.string().min(1),
  newPassword: z.string().min(8),
});

router.post("/auth/register", registerLimiter, async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    const code = registrationValidationCode(parsed.error);
    sendAuthError(res, 400, code, registrationValidationMessage(code));
    return;
  }

  const { email, password, name, role } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  try {
    getSecret();
    const passwordHash = await bcrypt.hash(password, 12);
    const { user, refreshToken } = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);
      if (existing.length > 0) {
        const error = new Error("Email already in use");
        (error as Error & { code?: string }).code = "23505";
        throw error;
      }

      const [createdUser] = await tx
        .insert(users)
        .values({ email: normalizedEmail, passwordHash, name, role })
        .returning();
      if (!createdUser) throw new Error("User insert returned no record");

      const refresh = createRefreshToken();
      await tx.insert(refreshTokens).values({
        userId: createdUser.id,
        tokenHash: refresh.tokenHash,
        expiresAt: refresh.expiresAt,
      });

      return { user: createdUser, refreshToken: refresh.token };
    });

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      role: user.role as "customer" | "business",
      name: user.name,
    };
    const accessToken = signAccess(authUser);

    req.log.info({ userId: user.id, role }, "New user registered");
    res.status(201).json({ accessToken, refreshToken, user: authUser });
  } catch (error) {
    if (isUniqueViolation(error)) {
      sendAuthError(
        res,
        409,
        "AUTH_EMAIL_IN_USE",
        "An account already exists with this email. Try signing in instead.",
      );
      return;
    }
    req.log.error({ err: error }, "Registration failed");
    sendAuthError(
      res,
      500,
      "AUTH_SERVER_ERROR",
      "We couldn’t create your account right now. Please try again.",
    );
  }
});

router.post("/auth/login", loginIpLimiter, loginLimiter, async (req, res) => {
  req.log.info("PROD_LOGIN_ENDPOINT_HIT");
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn("PROD_LOGIN_AUTH_FAILURE");
    sendAuthError(res, 401, "AUTH_INVALID_CREDENTIALS", "Invalid email or password.");
    return;
  }

  const { email, password } = parsed.data;
  try {
    req.log.info("PROD_LOGIN_AUTH_STARTED");
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    const passwordHash = user?.passwordHash ?? (await dummyPasswordHashPromise);
    const valid = await bcrypt.compare(password, passwordHash);
    if (!user || !valid) {
      req.log.warn("PROD_LOGIN_AUTH_FAILURE");
      sendAuthError(res, 401, "AUTH_INVALID_CREDENTIALS", "Invalid email or password.");
      return;
    }

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      role: user.role as "customer" | "business",
      name: user.name,
    };
    const accessToken = signAccess(authUser);
    const refreshToken = await issueRefreshToken(user.id);

    req.log.info({ userId: user.id }, "PROD_LOGIN_AUTH_SUCCESS");
    req.log.info({ userId: user.id }, "User logged in");
    res.json({ accessToken, refreshToken, user: authUser });
  } catch (error) {
    req.log.error({ err: error }, "PROD_LOGIN_DATABASE_ERROR");
    req.log.error({ err: error }, "Login failed");
    sendAuthError(
      res,
      500,
      "AUTH_SERVER_ERROR",
      "We couldn’t sign you in right now. Please try again.",
    );
  }
});

router.post("/auth/refresh", refreshLimiter, async (req, res) => {
  const parsed = RefreshSchema.safeParse(req.body);
  if (!parsed.success) {
    sendAuthError(res, 400, "AUTH_INVALID_REQUEST", "Refresh token required.");
    return;
  }

  const tokenHash = crypto
    .createHash("sha256")
    .update(parsed.data.refreshToken)
    .digest("hex");
  const replacementToken = deriveRetrySafeRefreshToken(parsed.data.refreshToken);
  const replacementTokenHash = crypto
    .createHash("sha256")
    .update(replacementToken)
    .digest("hex");
  const replacementExpiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1_000,
  );
  const retryGraceStartedAt = new Date(Date.now() - 5 * 60 * 1_000);

  try {
    const result = await db.transaction(async (tx) => {
      const [claimed] = await tx
        .delete(refreshTokens)
        .where(
          and(
            eq(refreshTokens.tokenHash, tokenHash),
            gt(refreshTokens.expiresAt, new Date()),
          ),
        )
        .returning({ userId: refreshTokens.userId });

      let userId = claimed?.userId;
      if (userId) {
        await tx.insert(refreshTokens).values({
          userId,
          tokenHash: replacementTokenHash,
          expiresAt: replacementExpiresAt,
        });
      } else {
        const [recentReplacement] = await tx
          .select({ userId: refreshTokens.userId })
          .from(refreshTokens)
          .where(
            and(
              eq(refreshTokens.tokenHash, replacementTokenHash),
              gt(refreshTokens.expiresAt, new Date()),
              gt(refreshTokens.createdAt, retryGraceStartedAt),
            ),
          )
          .limit(1);
        userId = recentReplacement?.userId;
      }

      if (!userId) return null;

      const [user] = await tx
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!user) return null;

      return user;
    });

    if (!result) {
      sendAuthError(
        res,
        401,
        "AUTH_SESSION_EXPIRED",
        "Your session has expired. Please sign in again.",
      );
      return;
    }

    const authUser: AuthUser = {
      id: result.id,
      email: result.email,
      role: result.role as "customer" | "business",
      name: result.name,
    };
    res.json({
      accessToken: signAccess(authUser),
      refreshToken: replacementToken,
      user: authUser,
    });
  } catch (error) {
    req.log.error({ err: error }, "Session refresh failed");
    sendAuthError(
      res,
      500,
      "AUTH_SERVER_ERROR",
      "We couldn’t refresh your session right now. Please try again.",
    );
  }
});

router.post("/auth/logout", async (req, res) => {
  const parsed = RefreshSchema.safeParse(req.body);
  try {
    if (parsed.success) {
      const presentedTokenHash = crypto
        .createHash("sha256")
        .update(parsed.data.refreshToken)
        .digest("hex");
      const retrySafeChildTokenHash = crypto
        .createHash("sha256")
        .update(deriveRetrySafeRefreshToken(parsed.data.refreshToken))
        .digest("hex");
      await db.transaction(async (tx) => {
        await tx
          .delete(refreshTokens)
          .where(
            inArray(refreshTokens.tokenHash, [
              presentedTokenHash,
              retrySafeChildTokenHash,
            ]),
          );
      });
    }
    res.json({ ok: true });
  } catch (error) {
    req.log.error({ err: error }, "Logout token invalidation failed");
    sendAuthError(
      res,
      500,
      "AUTH_SERVER_ERROR",
      "We couldn’t complete logout on the server.",
    );
  }
});

router.post("/auth/forgot-password", passwordLimiter, async (req, res) => {
  const parsed = ForgotSchema.safeParse(req.body);
  if (!parsed.success) {
    sendAuthError(res, 400, "AUTH_INVALID_EMAIL", "Enter a valid email address.");
    return;
  }

  const genericMessage =
    "If an account exists for that email, we’ll send password reset instructions.";
  try {
    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, parsed.data.email.toLowerCase()))
      .limit(1);

    if (!user) {
      res.json({ message: genericMessage });
      return;
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");
    const resetTokenExpiresAt = new Date(Date.now() + 60 * 60 * 1_000);

    await db
      .update(users)
      .set({ resetTokenHash, resetTokenExpiresAt })
      .where(eq(users.id, user.id));

    res.json({
      message: genericMessage,
      ...(process.env.NODE_ENV === "development" ? { resetToken } : {}),
    });
  } catch (error) {
    req.log.error({ err: error }, "Forgot password failed");
    sendAuthError(
      res,
      500,
      "AUTH_SERVER_ERROR",
      "We couldn’t process that request right now. Please try again.",
    );
  }
});

router.post("/auth/reset-password", passwordLimiter, async (req, res) => {
  const parsed = ResetSchema.safeParse(req.body);
  if (!parsed.success) {
    const code =
      parsed.error.issues[0]?.path[0] === "newPassword"
        ? "AUTH_WEAK_PASSWORD"
        : "AUTH_INVALID_REQUEST";
    sendAuthError(
      res,
      400,
      code,
      code === "AUTH_WEAK_PASSWORD"
        ? "Choose a stronger password."
        : "Invalid or expired reset request.",
    );
    return;
  }

  const { resetToken, newPassword } = parsed.data;
  const resetTokenHash = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  try {
    const [user] = await db
      .select()
      .from(users)
      .where(
        and(
          eq(users.resetTokenHash, resetTokenHash),
          gt(users.resetTokenExpiresAt!, new Date()),
        ),
      )
      .limit(1);

    if (!user) {
      sendAuthError(
        res,
        400,
        "AUTH_INVALID_REQUEST",
        "Invalid or expired reset request.",
      );
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash,
          resetTokenHash: null,
          resetTokenExpiresAt: null,
        })
        .where(eq(users.id, user.id));
      await tx.delete(refreshTokens).where(eq(refreshTokens.userId, user.id));
    });

    res.json({ message: "Password updated successfully" });
  } catch (error) {
    req.log.error({ err: error }, "Reset password failed");
    sendAuthError(
      res,
      500,
      "AUTH_SERVER_ERROR",
      "We couldn’t reset your password right now. Please try again.",
    );
  }
});

export default router;