import { Router } from "express";
import { z } from "../../lib/zod.js";
import { prisma } from "../../db/prisma.js";
import { asyncHandler } from "../../http/async-handler.js";
import { HttpError } from "../../http/errors.js";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { canBlockUser, canChangePassword, canReadUser, canUpdateUserStatus } from "../../policies/users.policy.js";
import { hashPassword, verifyPassword } from "../../utils/password.js";

export const usersRouter = Router();

const idParamSchema = z.object({ id: z.string().uuid() });
const listQuerySchema = z.object({
  take: z.coerce.number().int().min(1).max(100).optional().default(50),
  skip: z.coerce.number().int().min(0).optional().default(0)
});
const statusSchema = z.object({
  isActive: z.boolean()
});
const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(200).optional(),
    newPassword: z
      .string()
      .min(10)
      .max(200)
      .refine((p) => /[a-z]/i.test(p) && /\d/.test(p), "Password must contain letters and numbers")
  })
  .strict();

usersRouter.get(
  "/",
  requireAuth,
  requireRole("admin"),
  asyncHandler(async (req, res) => {
    const { take, skip } = listQuerySchema.parse(req.query);
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take,
      skip,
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
    res.json({ users });
  })
);

usersRouter.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const auth = req.auth!;

    if (!canReadUser(auth, id)) {
      throw new HttpError(403, "FORBIDDEN", "Forbidden");
    }

    const user = await prisma.user.findUnique({
      where: { id },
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
    if (!user) throw new HttpError(404, "NOT_FOUND", "User not found");

    res.json({ user });
  })
);

usersRouter.post(
  "/:id/block",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const auth = req.auth!;

    if (!canBlockUser(auth, id)) {
      throw new HttpError(403, "FORBIDDEN", "Forbidden");
    }

    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { isActive: false, tokenVersion: { increment: 1 } },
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
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
      return updated;
    });

    res.json({ user });
  })
);

usersRouter.post(
  "/:id/unblock",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const auth = req.auth!;

    if (!canUpdateUserStatus(auth, id)) throw new HttpError(403, "FORBIDDEN", "Forbidden");

    const user = await prisma.user.update({
      where: { id },
      data: { isActive: true, tokenVersion: { increment: 1 } },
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
    res.json({ user });
  })
);

usersRouter.patch(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const auth = req.auth!;
    if (!canUpdateUserStatus(auth, id)) throw new HttpError(403, "FORBIDDEN", "Forbidden");

    const { isActive } = statusSchema.parse(req.body);

    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: { isActive, tokenVersion: { increment: 1 } },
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
      if (!isActive) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() }
        });
      }
      return updated;
    });

    res.json({ user });
  })
);

usersRouter.post(
  "/:id/change-password",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const auth = req.auth!;
    if (!canChangePassword(auth, id)) throw new HttpError(403, "FORBIDDEN", "Forbidden");

    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { id },
      select: { passwordHash: true }
    });
    if (!user) throw new HttpError(404, "NOT_FOUND", "User not found");

    if (auth.role !== "admin") {
      if (!currentPassword) throw new HttpError(400, "VALIDATION_ERROR", "currentPassword is required");
      const ok = await verifyPassword(currentPassword, user.passwordHash);
      if (!ok) throw new HttpError(401, "INVALID_CREDENTIALS", "Invalid credentials");
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { passwordHash: await hashPassword(newPassword), tokenVersion: { increment: 1 } }
      });
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    });

    res.status(204).send();
  })
);

