import { prisma } from "../../db/prisma.js";
import { env } from "../../config/env.js";
import { randomToken, sha256 } from "../../utils/crypto.js";
import { HttpError } from "../../http/errors.js";

export type IssuedRefreshToken = {
  token: string;
  expiresAt: Date;
};

function refreshExpiresAt(now = new Date()): Date {
  const expires = new Date(now);
  expires.setDate(expires.getDate() + env.REFRESH_TOKEN_TTL_DAYS);
  return expires;
}

export async function issueRefreshToken(userId: string): Promise<IssuedRefreshToken> {
  const token = randomToken();
  const tokenHash = sha256(token);
  const expiresAt = refreshExpiresAt();

  await prisma.refreshToken.create({
    data: { userId, tokenHash, expiresAt }
  });

  return { token, expiresAt };
}

export async function rotateRefreshToken(rawToken: string): Promise<{ userId: string; newToken: string }> {
  const tokenHash = sha256(rawToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, revokedAt: true, expiresAt: true }
  });

  if (!existing) throw new HttpError(401, "UNAUTHORIZED", "Invalid refresh token");
  if (existing.revokedAt) throw new HttpError(401, "UNAUTHORIZED", "Refresh token revoked");
  if (existing.expiresAt.getTime() <= Date.now()) throw new HttpError(401, "UNAUTHORIZED", "Refresh token expired");

  const newToken = randomToken();
  const newHash = sha256(newToken);
  const newExpiresAt = refreshExpiresAt();

  await prisma.$transaction(async (tx) => {
    const created = await tx.refreshToken.create({
      data: {
        userId: existing.userId,
        tokenHash: newHash,
        expiresAt: newExpiresAt
      },
      select: { id: true }
    });

    await tx.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date(), replacedById: created.id }
    });
  });

  return { userId: existing.userId, newToken };
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  const tokenHash = sha256(rawToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

export async function revokeAllUserRefreshTokens(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() }
  });
}

