import type { RequestHandler } from "express";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../http/errors.js";
import { verifyAccessToken } from "../utils/jwt.js";

export type AuthUser = {
  id: string;
  role: "admin" | "user";
  tokenVersion: number;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthUser;
    }
  }
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;

  if (!token) return next(new HttpError(401, "UNAUTHORIZED", "Missing bearer token"));

  let payload: AuthUser;
  try {
    const verified = verifyAccessToken(token);
    payload = { id: verified.sub, role: verified.role, tokenVersion: verified.tv };
  } catch {
    return next(new HttpError(401, "UNAUTHORIZED", "Invalid token"));
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    select: { id: true, role: true, isActive: true, tokenVersion: true }
  });

  if (!user) return next(new HttpError(401, "UNAUTHORIZED", "User not found"));
  if (!user.isActive) return next(new HttpError(403, "USER_BLOCKED", "User is blocked"));
  if (user.tokenVersion !== payload.tokenVersion) {
    return next(new HttpError(401, "UNAUTHORIZED", "Token revoked"));
  }

  req.auth = { id: user.id, role: user.role, tokenVersion: user.tokenVersion };
  next();
};

export function requireRole(role: AuthUser["role"]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) return next(new HttpError(401, "UNAUTHORIZED", "Missing auth"));
    if (req.auth.role !== role) return next(new HttpError(403, "FORBIDDEN", "Forbidden"));
    next();
  };
}

