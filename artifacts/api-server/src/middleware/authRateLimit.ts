import type { Request, RequestHandler } from "express";

interface RateLimitEntry {
  failures: number;
  resetAt: number;
}

interface AuthRateLimitOptions {
  prefix: string;
  windowMs: number;
  maxFailures: number;
  scope?: "ip" | "email" | "ip-email";
}

const entries = new Map<string, RateLimitEntry>();
const MAX_TRACKED_KEYS = 10_000;

function normalizedEmail(req: Request): string {
  const email = typeof req.body?.email === "string" ? req.body.email : "";
  return email.trim().toLowerCase();
}

function keyFor(req: Request, options: AuthRateLimitOptions): string {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  if (options.scope === "email") {
    return `${options.prefix}:${normalizedEmail(req) || "missing"}`;
  }
  if (options.scope === "ip-email") {
    return `${options.prefix}:${ip}:${normalizedEmail(req) || "missing"}`;
  }
  return `${options.prefix}:${ip}`;
}

function currentEntry(key: string, windowMs: number): RateLimitEntry {
  const now = Date.now();
  const existing = entries.get(key);
  if (!existing || existing.resetAt <= now) {
    if (!existing) {
      for (const [candidateKey, candidate] of entries) {
        if (candidate.resetAt <= now) entries.delete(candidateKey);
      }
      if (entries.size >= MAX_TRACKED_KEYS) {
        const earliestResetAt = Math.min(
          ...Array.from(entries.values(), (candidate) => candidate.resetAt),
        );
        return {
          failures: Number.MAX_SAFE_INTEGER,
          resetAt: earliestResetAt,
        };
      }
    }
    const next = { failures: 0, resetAt: now + windowMs };
    entries.set(key, next);
    return next;
  }
  return existing;
}

export function authRateLimit(options: AuthRateLimitOptions): RequestHandler {
  return (req, res, next) => {
    const key = keyFor(req, options);
    const entry = currentEntry(key, options.windowMs);

    if (entry.failures >= options.maxFailures) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - Date.now()) / 1_000));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({
        code: "AUTH_RATE_LIMITED",
        error: "Too many attempts. Please wait a moment and try again.",
      });
      return;
    }

    res.once("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        entries.delete(key);
      } else if ([400, 401, 403, 409].includes(res.statusCode)) {
        const latest = currentEntry(key, options.windowMs);
        latest.failures += 1;
      }
    });
    next();
  };
}