import argon2 from "argon2";
import { createHash, randomUUID } from "node:crypto";
import { decodeJwt } from "jose";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { OrganizationRole } from "@prisma/client";
import { app } from "../app.js";
import { getConfig } from "../config/env.js";
import { prisma } from "../db/prisma.js";

const origin = "http://localhost:5173";
const emailPrefix = "p2test-";
const orgPrefix = "P2TEST-";
const password = "correct horse battery staple";
type TestAgent = ReturnType<typeof request.agent>;

function uniqueEmail() {
  return `${emailPrefix}${randomUUID()}@example.test`;
}

function cookieValue(response: request.Response, name: string): string {
  const rawCookies = response.headers["set-cookie"];
  const cookies = Array.isArray(rawCookies) ? rawCookies : rawCookies ? [rawCookies] : [];
  const cookie = cookies.find((value) => value.startsWith(`${name}=`));
  if (!cookie) throw new Error(`Missing ${name} cookie`);
  return cookie.slice(name.length + 1, cookie.indexOf(";"));
}

async function register(agent: TestAgent = request.agent(app), email = uniqueEmail()) {
  const response = await agent
    .post("/api/v1/auth/register")
    .set("Origin", origin)
    .send({ name: "Phase 2 Test User", email, password });
  return { agent, response, email, csrf: cookieValue(response, "devflow_csrf") };
}

function csrfRequest(agent: TestAgent, method: "post" | "patch", path: string, csrf: string) {
  return agent[method](path).set("Origin", origin).set("x-csrf-token", csrf);
}

afterEach(async () => {
  await prisma.organization.deleteMany({ where: { name: { startsWith: orgPrefix } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: emailPrefix } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("authentication", () => {
  it("registers with Argon2id and sets only secure session cookies", async () => {
    const email = uniqueEmail();
    const priorNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    let response: Awaited<ReturnType<typeof register>>["response"];
    try {
      ({ response } = await register(request.agent(app), email));
    } finally {
      if (priorNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = priorNodeEnv;
    }
    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({ email });
    expect(response.body.data.user).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain("refreshToken");

    const rawSetCookies = response.headers["set-cookie"];
    const setCookies = Array.isArray(rawSetCookies) ? rawSetCookies : rawSetCookies ? [rawSetCookies] : [];
    const accessCookie = setCookies.find((cookie) => cookie.startsWith("devflow_access="));
    const refreshCookie = setCookies.find((cookie) => cookie.startsWith("devflow_refresh="));
    const csrfCookie = setCookies.find((cookie) => cookie.startsWith("devflow_csrf="));
    expect(accessCookie).toContain("HttpOnly");
    expect(refreshCookie).toContain("HttpOnly");
    expect(accessCookie).toContain("Secure");
    expect(refreshCookie).toContain("Secure");
    expect(accessCookie).toContain("SameSite=Lax");
    expect(accessCookie).toContain("Path=/api/v1");
    expect(refreshCookie).toContain("Path=/api/v1/auth");
    expect(csrfCookie).not.toContain("HttpOnly");
    expect(csrfCookie).toContain("Secure");
    const accessToken = accessCookie?.slice("devflow_access=".length, accessCookie.indexOf(";"));
    expect(accessToken).toBeDefined();
    const claims = decodeJwt(accessToken!);
    expect(claims).toMatchObject({ iss: "devflow-api", aud: "devflow-web" });
    expect(claims.exp! - claims.iat!).toBe(15 * 60);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordHash).not.toBe(password);
    expect(await argon2.verify(user.passwordHash, password)).toBe(true);
  });

  it("logs in and rejects invalid credentials with the same generic response", async () => {
    const email = uniqueEmail();
    await prisma.user.create({
      data: { name: "Login Test", email, passwordHash: await argon2.hash(password, { type: argon2.argon2id }) }
    });

    const successful = await request.agent(app).post("/api/v1/auth/login").set("Origin", origin).send({ email, password });
    expect(successful.status).toBe(200);
    expect(successful.body.data.user.email).toBe(email);

    const invalid = await request(app).post("/api/v1/auth/login").set("Origin", origin).send({ email, password: "wrong password" });
    const missing = await request(app).post("/api/v1/auth/login").set("Origin", origin).send({ email: uniqueEmail(), password });
    expect(invalid.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(invalid.body).toEqual(missing.body);
  });

  it("rotates refresh tokens and revokes the prior token", async () => {
    const { agent, response: registration, csrf } = await register();
    const oldToken = cookieValue(registration, "devflow_refresh");
    const oldHash = createHash("sha256").update(oldToken).digest("hex");
    const refreshed = await csrfRequest(agent, "post", "/api/v1/auth/refresh", csrf).send({});

    expect(refreshed.status).toBe(200);
    const nextToken = cookieValue(refreshed, "devflow_refresh");
    // Compare booleans so a failed assertion can never include raw token values in output.
    expect(nextToken === oldToken).toBe(false);
    expect(await prisma.refreshToken.findUnique({ where: { tokenHash: oldHash } })).toMatchObject({ revokedAt: expect.any(Date) });
    const nextHash = createHash("sha256").update(nextToken).digest("hex");
    expect(await prisma.refreshToken.findUnique({ where: { tokenHash: nextHash } })).toMatchObject({ revokedAt: null });

    const rotatedCsrf = cookieValue(refreshed, "devflow_csrf");
    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", `devflow_refresh=${oldToken}; devflow_csrf=${rotatedCsrf}`)
      .set("x-csrf-token", rotatedCsrf)
      .send({});
    expect(replay.status).toBe(401);
    expect(await prisma.refreshToken.findUnique({ where: { tokenHash: nextHash } })).toMatchObject({ revokedAt: expect.any(Date) });
  });

  it("revokes the refresh session on logout and rejects replay", async () => {
    const { agent, response: registration, csrf } = await register();
    const refreshToken = cookieValue(registration, "devflow_refresh");
    const accessToken = cookieValue(registration, "devflow_access");
    const tokenHash = createHash("sha256").update(refreshToken).digest("hex");

    const loggedOut = await csrfRequest(agent, "post", "/api/v1/auth/logout", csrf).send({});
    expect(loggedOut.status).toBe(200);
    expect(loggedOut.body.data.loggedOut).toBe(true);
    expect(await prisma.refreshToken.findUnique({ where: { tokenHash } })).toMatchObject({ revokedAt: expect.any(Date) });

    const copiedAccessToken = await request(app).get("/api/v1/auth/me").set("Cookie", `devflow_access=${accessToken}`);
    expect(copiedAccessToken.status).toBe(200);

    const replay = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", `devflow_refresh=${refreshToken}; devflow_csrf=${csrf}`)
      .set("x-csrf-token", csrf)
      .send({});
    expect(replay.status).toBe(401);
  });

  it("protects /me and returns only the authenticated user's public profile", async () => {
    const anonymous = await request(app).get("/api/v1/auth/me");
    expect(anonymous.status).toBe(401);

    const { agent, response: registration, email } = await register();
    const current = await agent.get("/api/v1/auth/me");
    expect(current.status).toBe(200);
    expect(current.body.data.user.email).toBe(email);
    expect(current.body.data.user).not.toHaveProperty("passwordHash");
    expect(JSON.stringify(registration.body)).not.toContain("passwordHash");
  });

  it("rejects an unexpected browser origin and missing CSRF token", async () => {
    const badOrigin = await request(app).post("/api/v1/auth/register").set("Origin", "https://attacker.invalid").send({
      name: "Test", email: uniqueEmail(), password
    });
    expect(badOrigin.status).toBe(403);

    const missingOrigin = await request(app).post("/api/v1/auth/register").send({
      name: "Test", email: uniqueEmail(), password
    });
    expect(missingOrigin.status).toBe(403);
    expect(missingOrigin.body.error.code).toBe("ORIGIN_NOT_ALLOWED");

    const { agent } = await register();
    const noCsrf = await agent.post("/api/v1/organizations").set("Origin", origin).send({ name: `${orgPrefix}Blocked` });
    expect(noCsrf.status).toBe(403);
    expect(noCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");
  });
});

describe("organizations and memberships", () => {
  it("creates an organization and its owner membership atomically", async () => {
    const { agent, csrf, response: registration } = await register();
    const userId = registration.body.data.user.id as string;
    const created = await csrfRequest(agent, "post", "/api/v1/organizations", csrf)
      .send({ name: `${orgPrefix}Owned Workspace`, ownerId: "00000000-0000-4000-8000-000000000000", role: "DEVELOPER" });

    expect(created.status).toBe(201);
    const organizationId = created.body.data.organization.id as string;
    expect(created.body.data.organization.ownerId).toBe(userId);
    expect(created.body.data.membership).toMatchObject({ userId, role: "OWNER" });
    expect(await prisma.membership.findUnique({ where: { userId_organizationId: { userId, organizationId } } }))
      .toMatchObject({ role: OrganizationRole.OWNER });
  });

  it("lists only organizations for the signed-in user and isolates retrieval/members", async () => {
    const owner = await register();
    const foreignUser = await register();
    const created = await csrfRequest(owner.agent, "post", "/api/v1/organizations", owner.csrf)
      .send({ name: `${orgPrefix}Private Workspace` });
    const organizationId = created.body.data.organization.id as string;

    const listed = await owner.agent.get("/api/v1/organizations");
    expect(listed.status).toBe(200);
    expect(listed.body.data.organizations.map((item: { id: string }) => item.id)).toContain(organizationId);
    const detail = await owner.agent.get(`/api/v1/organizations/${organizationId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.organization.role).toBe("OWNER");
    const members = await owner.agent.get(`/api/v1/organizations/${organizationId}/members`);
    expect(members.status).toBe(200);
    expect(members.body.data.members).toHaveLength(1);

    const foreignList = await foreignUser.agent.get("/api/v1/organizations");
    const foreignDetail = await foreignUser.agent.get(`/api/v1/organizations/${organizationId}`);
    const foreignMembers = await foreignUser.agent.get(`/api/v1/organizations/${organizationId}/members`);
    const foreignRoleUpdate = await csrfRequest(
      foreignUser.agent,
      "patch",
      `/api/v1/organizations/${organizationId}/members/${owner.response.body.data.user.id}`,
      foreignUser.csrf
    ).send({ role: "DEVELOPER" });
    expect(foreignList.body.data.organizations).toHaveLength(0);
    expect(foreignDetail.status).toBe(404);
    expect(foreignMembers.status).toBe(404);
    expect(foreignRoleUpdate.status).toBe(404);
    expect(await prisma.membership.findUnique({
      where: { userId_organizationId: { userId: owner.response.body.data.user.id, organizationId } }
    })).toMatchObject({ role: OrganizationRole.OWNER });
  });

  it("allows owners to change member roles and denies developers", async () => {
    const owner = await register();
    const developer = await register();
    const admin = await register();
    const created = await csrfRequest(owner.agent, "post", "/api/v1/organizations", owner.csrf)
      .send({ name: `${orgPrefix}Roles Workspace` });
    const organizationId = created.body.data.organization.id as string;
    const developerId = developer.response.body.data.user.id as string;
    const adminId = admin.response.body.data.user.id as string;
    await prisma.membership.create({ data: { organizationId, userId: developerId, role: OrganizationRole.DEVELOPER } });
    await prisma.membership.create({ data: { organizationId, userId: adminId, role: OrganizationRole.ADMIN } });

    const denied = await csrfRequest(developer.agent, "patch", `/api/v1/organizations/${organizationId}/members/${developerId}`, developer.csrf)
      .send({ role: "MANAGER" });
    expect(denied.status).toBe(403);

    const updated = await csrfRequest(owner.agent, "patch", `/api/v1/organizations/${organizationId}/members/${developerId}`, owner.csrf)
      .send({ role: "MANAGER" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.membership.role).toBe("MANAGER");

    const ownerRoleChange = await csrfRequest(owner.agent, "patch", `/api/v1/organizations/${organizationId}/members/${owner.response.body.data.user.id}`, owner.csrf)
      .send({ role: "ADMIN" });
    expect(ownerRoleChange.status).toBe(409);
    expect(await prisma.membership.findUnique({
      where: { userId_organizationId: { userId: owner.response.body.data.user.id, organizationId } }
    })).toMatchObject({ role: OrganizationRole.OWNER });

    const adminEscalation = await csrfRequest(admin.agent, "patch", `/api/v1/organizations/${organizationId}/members/${developerId}`, admin.csrf)
      .send({ role: "ADMIN" });
    expect(adminEscalation.status).toBe(403);
  });

  it("allows only one refresh to win when the same token is used concurrently", async () => {
    const { response: registration, csrf, email } = await register();
    const refreshToken = cookieValue(registration, "devflow_refresh");
    const cookie = `devflow_refresh=${refreshToken}; devflow_csrf=${csrf}`;
    const refreshRequest = () => request(app)
      .post("/api/v1/auth/refresh")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .set("x-csrf-token", csrf)
      .send({});

    const responses = await Promise.all([refreshRequest(), refreshRequest()]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const activeTokens = await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } });
    expect(activeTokens).toBeLessThanOrEqual(1);
  });

  it("rejects an undersized access-token secret", () => {
    const originalSecret = process.env.AUTH_ACCESS_TOKEN_SECRET;
    process.env.AUTH_ACCESS_TOKEN_SECRET = "too-short";
    try {
      expect(() => getConfig()).toThrow("at least 32 bytes");
    } finally {
      if (originalSecret === undefined) delete process.env.AUTH_ACCESS_TOKEN_SECRET;
      else process.env.AUTH_ACCESS_TOKEN_SECRET = originalSecret;
    }
  });
});

describe("authentication rate limiting", () => {
  it("limits repeated authentication requests", async () => {
    let limited = false;
    for (let attempt = 0; attempt < 31 && !limited; attempt += 1) {
      const response = await request(app).get("/api/v1/auth/me");
      if (response.status === 429) {
        limited = true;
        expect(response.body.error.code).toBe("RATE_LIMITED");
      } else {
        expect(response.status).toBe(401);
      }
    }
    expect(limited).toBe(true);
  });
});
