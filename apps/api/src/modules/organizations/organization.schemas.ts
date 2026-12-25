import { z } from "zod";

export const organizationIdSchema = z.string().uuid();
export const createOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(100)
});

export const updateMembershipRoleSchema = z.object({
  role: z.enum(["ADMIN", "MANAGER", "DEVELOPER"])
});
