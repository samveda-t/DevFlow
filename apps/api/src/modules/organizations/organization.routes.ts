import { OrganizationRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { enforceOrigin, requireCsrf } from "../../middleware/security.js";
import * as controller from "./organization.controller.js";
import { loadOrganizationMembership, requireOrganizationRoles } from "./organization.middleware.js";

export const organizationRouter = Router();

organizationRouter.use(authenticate);
organizationRouter.get("/", controller.list);
organizationRouter.post("/", enforceOrigin, requireCsrf, controller.create);
organizationRouter.get("/:organizationId/members", loadOrganizationMembership, controller.members);
organizationRouter.patch(
  "/:organizationId/members/:userId",
  enforceOrigin,
  requireCsrf,
  loadOrganizationMembership,
  requireOrganizationRoles(OrganizationRole.OWNER, OrganizationRole.ADMIN),
  controller.updateMemberRole
);
organizationRouter.get("/:organizationId", loadOrganizationMembership, controller.get);
