import { OrganizationRole } from "@prisma/client";
import type { RequestHandler } from "express";
import { prisma } from "../../db/prisma.js";
import { AppError } from "../../utils/app-error.js";
import { organizationIdSchema } from "./organization.schemas.js";

export type OrganizationAccess = {
  organizationId: string;
  userId: string;
  role: OrganizationRole;
};

export const loadOrganizationMembership: RequestHandler = async (request, response, next) => {
  try {
    if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
    const organizationId = organizationIdSchema.parse(request.params.organizationId);
    const membership = await prisma.membership.findUnique({
      where: { userId_organizationId: { userId: request.auth.userId, organizationId } },
      select: { organizationId: true, userId: true, role: true }
    });
    if (!membership) throw new AppError(404, "ORGANIZATION_NOT_FOUND", "Organization was not found");
    response.locals.organizationAccess = membership satisfies OrganizationAccess;
    next();
  } catch (error) {
    next(error);
  }
};

export function requireOrganizationRoles(...roles: OrganizationRole[]): RequestHandler {
  return (_request, response, next) => {
    const access = response.locals.organizationAccess as OrganizationAccess | undefined;
    if (!access) {
      next(new AppError(403, "ROLE_FORBIDDEN", "Organization access is required"));
      return;
    }
    if (!roles.includes(access.role)) {
      next(new AppError(403, "ROLE_FORBIDDEN", "Your organization role cannot perform this action"));
      return;
    }
    next();
  };
}
