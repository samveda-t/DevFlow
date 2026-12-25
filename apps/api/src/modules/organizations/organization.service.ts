import { OrganizationRole, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/app-error.js";

function slugPart(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "workspace";
}

export async function createOrganization(userId: string, name: string) {
  const organization = await prisma.$transaction(async (tx) => tx.organization.create({
    data: {
      name,
      slug: `${slugPart(name)}-${randomUUID().slice(0, 8)}`,
      ownerId: userId,
      memberships: { create: { userId, role: OrganizationRole.OWNER } }
    },
    select: { id: true, name: true, slug: true, ownerId: true, createdAt: true, updatedAt: true }
  }));

  return { organization, membership: { userId, role: OrganizationRole.OWNER } };
}

export async function listOrganizations(userId: string) {
  const memberships = await prisma.membership.findMany({
    where: { userId },
    orderBy: { joinedAt: "asc" },
    select: {
      role: true,
      joinedAt: true,
      organization: { select: { id: true, name: true, slug: true, ownerId: true, createdAt: true, updatedAt: true } }
    }
  });
  return memberships.map(({ organization, role, joinedAt }) => ({ ...organization, role, joinedAt }));
}

export async function getOrganization(organizationId: string, userId: string) {
  const membership = await prisma.membership.findUnique({
    where: { userId_organizationId: { userId, organizationId } },
    select: {
      role: true,
      organization: { select: { id: true, name: true, slug: true, ownerId: true, createdAt: true, updatedAt: true } }
    }
  });
  if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization was not found");
  return { ...membership.organization, role: membership.role };
}

export async function listMembers(organizationId: string) {
  return prisma.membership.findMany({
    where: { organizationId },
    orderBy: { joinedAt: "asc" },
    select: {
      role: true,
      joinedAt: true,
      user: { select: { id: true, name: true, email: true, avatarUrl: true } }
    }
  });
}

export async function updateMemberRole(
  organizationId: string,
  targetUserId: string,
  actorUserId: string,
  role: Exclude<OrganizationRole, "OWNER">
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const [organization, actor, target] = await Promise.all([
        tx.organization.findUnique({ where: { id: organizationId }, select: { ownerId: true } }),
        tx.membership.findUnique({
          where: { userId_organizationId: { userId: actorUserId, organizationId } },
          select: { role: true }
        }),
        tx.membership.findUnique({
          where: { userId_organizationId: { userId: targetUserId, organizationId } },
          select: { role: true }
        })
      ]);
      if (!actor || (actor.role !== OrganizationRole.OWNER && actor.role !== OrganizationRole.ADMIN)) {
        throw new AppError(403, "ROLE_FORBIDDEN", "Your organization role cannot perform this action");
      }
      if (!organization || !target) throw new AppError(404, "MEMBER_NOT_FOUND", "Organization member was not found");
      if (targetUserId === organization.ownerId || target.role === OrganizationRole.OWNER) {
        throw new AppError(409, "OWNER_ROLE_FIXED", "The organization owner's role cannot be changed");
      }
      if (actor.role !== OrganizationRole.OWNER && target.role === OrganizationRole.ADMIN) {
        throw new AppError(403, "ROLE_FORBIDDEN", "Only an owner can change an administrator's role");
      }
      if (actor.role !== OrganizationRole.OWNER && role === OrganizationRole.ADMIN) {
        throw new AppError(403, "ROLE_FORBIDDEN", "Only an owner can grant administrator access");
      }

      return tx.membership.update({
        where: { userId_organizationId: { userId: targetUserId, organizationId } },
        data: { role },
        select: { userId: true, organizationId: true, role: true, joinedAt: true }
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new AppError(404, "MEMBER_NOT_FOUND", "Organization member was not found");
    }
    throw error;
  }
}
