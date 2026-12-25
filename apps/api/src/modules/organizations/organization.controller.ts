import { OrganizationRole } from "@prisma/client";
import type { RequestHandler } from "express";
import { asyncHandler } from "../../utils/async-handler.js";
import { AppError } from "../../utils/app-error.js";
import { createOrganizationSchema, organizationIdSchema, updateMembershipRoleSchema } from "./organization.schemas.js";
import { OrganizationAccess } from "./organization.middleware.js";
import * as organizationService from "./organization.service.js";

export const create: RequestHandler = asyncHandler(async (request, response) => {
  if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
  const input = createOrganizationSchema.parse(request.body);
  const result = await organizationService.createOrganization(request.auth.userId, input.name);
  response.status(201).json({ data: result });
});

export const list: RequestHandler = asyncHandler(async (request, response) => {
  if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
  const organizations = await organizationService.listOrganizations(request.auth.userId);
  response.status(200).json({ data: { organizations } });
});

export const get: RequestHandler = asyncHandler(async (request, response) => {
  if (!request.auth) throw new AppError(401, "UNAUTHENTICATED", "Authentication is required");
  const organizationId = organizationIdSchema.parse(request.params.organizationId);
  const organization = await organizationService.getOrganization(organizationId, request.auth.userId);
  response.status(200).json({ data: { organization } });
});

export const members: RequestHandler = asyncHandler(async (_request, response) => {
  const access = response.locals.organizationAccess as OrganizationAccess;
  const members = await organizationService.listMembers(access.organizationId);
  response.status(200).json({ data: { members } });
});

export const updateMemberRole: RequestHandler = asyncHandler(async (request, response) => {
  const access = response.locals.organizationAccess as OrganizationAccess;
  const targetUserId = organizationIdSchema.parse(request.params.userId);
  const input = updateMembershipRoleSchema.parse(request.body);
  const membership = await organizationService.updateMemberRole(
    access.organizationId,
    targetUserId,
    access.userId,
    input.role as Exclude<OrganizationRole, "OWNER">
  );
  response.status(200).json({ data: { membership } });
});
