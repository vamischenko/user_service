import { Router } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../../db/prisma.js";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import { validateBody } from "../../http/validate.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";
import { signAccessToken } from "../../utils/jwt.js";
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from "./auth.schemas.js";
import {
  issueRefreshToken,
  revokeRefreshToken,
  rotateRefreshToken
} from "./refresh-token.service.js";

export const authRouter = Router();

const registerLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false
});

authRouter.post(
  "/register",
  registerLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { fullName, birthDate, email, password } = req.body as {
      fullName: string;
      birthDate: Date;
      email: string;
      password: string;
    };

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        fullName,
        birthDate,
        email,
        passwordHash,
        role: "user",
        isActive: true
      },
      select: {
        id: true,
        fullName: true,
        birthDate: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true
      }
    });

    res.status(201).json({ user });
  })
);

authRouter.post(
  "/login",
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, isActive: true, passwordHash: true, tokenVersion: true }
    });

    if (!user) throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid credentials");
    if (!user.isActive) throw new HttpError(403, "USER_BLOCKED", "User is blocked");

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid credentials");

    const accessToken = signAccessToken({ sub: user.id, role: user.role, tv: user.tokenVersion });
    const refresh = await issueRefreshToken(user.id);
    res.json({ accessToken, refreshToken: refresh.token, refreshTokenExpiresAt: refresh.expiresAt });
  })
);

authRouter.post(
  "/refresh",
  refreshLimiter,
  validateBody(refreshSchema),
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body as { refreshToken: string };
    const rotated = await rotateRefreshToken(refreshToken);
    const user = await prisma.user.findUnique({
      where: { id: rotated.userId },
      select: { id: true, role: true, isActive: true, tokenVersion: true }
    });
    if (!user) throw new HttpError(401, "UNAUTHORIZED", "User not found");
    if (!user.isActive) throw new HttpError(403, "USER_BLOCKED", "User is blocked");

    const accessToken = signAccessToken({ sub: user.id, role: user.role, tv: user.tokenVersion });
    res.json({ accessToken, refreshToken: rotated.newToken });
  })
);

authRouter.post(
  "/logout",
  refreshLimiter,
  validateBody(logoutSchema),
  asyncHandler(async (req, res) => {
    const { refreshToken } = req.body as { refreshToken: string };
    await revokeRefreshToken(refreshToken);
    res.status(204).send();
  })
);

