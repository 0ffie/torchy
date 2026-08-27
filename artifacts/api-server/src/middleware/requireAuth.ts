import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthUser {
  id: number;
  email: string;
  role: "customer" | "business";
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({
      code: "AUTH_SESSION_EXPIRED",
      error: "Authentication required.",
    });
    return;
  }

  const token = header.slice(7);
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({
      code: "AUTH_SERVER_ERROR",
      error: "Authentication service unavailable.",
    });
    return;
  }

  try {
    const payload = jwt.verify(token, secret) as AuthUser & { iat: number; exp: number };
    req.user = { id: payload.id, email: payload.email, role: payload.role, name: payload.name };
    next();
  } catch {
    res.status(401).json({
      code: "AUTH_SESSION_EXPIRED",
      error: "Your session has expired. Please sign in again.",
    });
  }
}

export function requireRole(role: "customer" | "business") {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        code: "AUTH_SESSION_EXPIRED",
        error: "Authentication required.",
      });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  };
}
