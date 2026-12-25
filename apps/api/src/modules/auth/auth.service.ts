import argon2 from "argon2";
import { randomBytes } from "node:crypto";
import type { Prisma, User } from "@prisma/client";
import { prisma as defaultPrisma } from "../../db/prisma.js";
import { AppError } from "../../utils/app-error.js";
import { createAccessToken, createRefreshToken, hashToken, REFRESH_TOKEN_TTL_MS } from "../../utils/tokens.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const dummyPasswordHash = argon2.hash(randomBytes(32));

type Db = Prisma.TransactionClient | typeof defaultPrisma;
type Session = { accessToken: string; refreshToken: string; csrfToken: string };
export type SafeUser = Pick<User, "id" | "name" | "email" | "avatarUrl" | "createdAt">;

function safeUser(user: User): SafeUser {
  const { id, name, email, avatarUrl, createdAt } = user;
  return { id, name, email, avatarUrl, createdAt };
}

async function createRefreshRecord(db: Db, userId: string, refreshToken: string) {
  await db.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS)
    }
  });
}

async function issueSession(userId: string, db: Db = defaultPrisma): Promise<Session> {
  const refreshToken = createRefreshToken();
  const accessToken = await createAccessToken(userId);
  await createRefreshRecord(db, userId, refreshToken);
  return { accessToken, refreshToken, csrfToken: randomBytes(32).toString("base64url") };
}

export async function register(input: RegisterInput) {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  try {
    const user = await defaultPrisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { name: input.name, email: input.email, passwordHash }
      });
      const session = await issueSession(created.id, tx);
      return { user: created, session };
    });
    return { user: safeUser(user.user), session: user.session };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new AppError(409, "EMAIL_ALREADY_REGISTERED", "An account with this email already exists");
    }
    throw error;
  }
}

export async function login(input: LoginInput) {
  const user = await defaultPrisma.user.findUnique({ where: { email: input.email } });
  const passwordHash = user?.passwordHash ?? await dummyPasswordHash;
  const matches = await argon2.verify(passwordHash, input.password).catch(() => false);
  if (!user || !matches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect");
  }

  const session = await issueSession(user.id);
  return { user: safeUser(user), session };
}

export async function refresh(token: string) {
  const tokenHash = hashToken(token);
  const now = new Date();
  const prior = await defaultPrisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!prior || prior.expiresAt <= now) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh session is invalid or expired");
  }
  if (prior.revokedAt) {
    // A previously rotated token was replayed; invalidate the user's remaining sessions.
    await defaultPrisma.refreshToken.updateMany({
      where: { userId: prior.userId, revokedAt: null },
      data: { revokedAt: now }
    });
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh session is invalid or expired");
  }

  const nextRefreshToken = createRefreshToken();
  const accessToken = await createAccessToken(prior.userId);
  const nextTokenHash = hashToken(nextRefreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  try {
    await defaultPrisma.$transaction(async (tx) => {
      const changed = await tx.refreshToken.updateMany({
        where: { id: prior.id, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now }
      });
      if (changed.count !== 1) throw new AppError(401, "INVALID_REFRESH_TOKEN", "Refresh session is invalid or expired");
      await tx.refreshToken.create({ data: { userId: prior.userId, tokenHash: nextTokenHash, expiresAt } });
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw error;
  }

  return {
    user: await defaultPrisma.user.findUniqueOrThrow({ where: { id: prior.userId } }).then(safeUser),
    session: { accessToken, refreshToken: nextRefreshToken, csrfToken: randomBytes(32).toString("base64url") }
  };
}

export async function logout(token?: string) {
  if (token) {
    await defaultPrisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
}

export async function getCurrentUser(userId: string): Promise<SafeUser> {
  const user = await defaultPrisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
  return safeUser(user);
}
