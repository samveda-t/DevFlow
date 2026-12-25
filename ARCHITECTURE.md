# DevFlow architecture

## Scope

This document records the intended six-phase design and the decisions implemented through Phase 2. Future checklist items remain open until implemented and verified.

## Monorepo

Use npm workspaces with three packages:

- `apps/api`: Node.js, Express, TypeScript, REST API under `/api/v1`.
- `apps/web`: React, TypeScript, Vite single-page application.
- `packages/shared`: small package for stable cross-runtime types/schemas as the API surface grows.

The root owns shared scripts and the lockfile. Each application owns its runtime dependencies and build configuration. Root scripts run both development servers and provide consistent type-check/build entry points.

## Runtime and API

The API is split into an Express app (middleware/routes, safe to import) and a server entry point (environment loading/listening). Routes should delegate to controllers, services, and repositories as feature modules arrive. The initial health endpoint is `GET /api/v1/health`; it reports process liveness and does not imply that database migrations or every dependency are ready.

Use JSON REST responses, centralized errors, Zod request validation, and `/api/v1` versioning. Authentication and all resource authorization belong on the server. The browser must never be treated as an authorization boundary.

## Persistence

PostgreSQL is the source of truth. Local development uses Docker Compose with a named database volume and health check. Prisma 6 is selected for a predictable schema-first setup and broad ecosystem compatibility; the database URL is environment-provided. UUID primary keys, explicit foreign keys, timestamps, uniqueness, indexes, enums, and cascade behavior are expressed in `apps/api/prisma/schema.prisma`.

The initial schema includes all requested entities so later phases can build on a consistent data model. Schema presence alone does not mean feature behavior, authorization, migration history, or seed data has been implemented. Prisma migrations should be committed alongside each later schema change.

## Frontend

The web app starts as a small React/Vite shell. Future route groups and feature modules follow the structure in the specification. TanStack Query owns server state; React Hook Form and Zod handle forms; shared fetch helpers centralize API errors. Socket.IO events are invalidation/notification signals, while persisted REST/database state remains authoritative.

## Security decisions for later phases

- Hash passwords with Argon2 or bcrypt; never store plaintext credentials.
- Keep access tokens short-lived and refresh tokens in HTTP-only cookies, storing only token hashes and rotating/revoking them server-side.
- Set CORS to known web origins, choose cookie attributes based on deployment topology, and add CSRF protection where cross-site cookie use requires it.
- Apply rate limits, secure headers, Zod validation, and consistent error handling.
- Resolve organization membership and role on the server for every tenant-scoped request and socket subscription.
- Never log secrets or return password/token hashes.

## Phase 2 authentication and organization foundation

- Passwords use Argon2id. The access token is a 15-minute HS256 JWT stored in an HTTP-only cookie; `AUTH_ACCESS_TOKEN_SECRET` must be configured outside source control.
- Refresh sessions use opaque random tokens, store only SHA-256 token hashes in the existing `RefreshToken` table, rotate atomically, and revoke remaining refresh sessions if a rotated token is replayed. A simultaneous refresh may cause one request to succeed and a replay detection to revoke the replacement session; clients should serialize refresh requests. Logout revokes the current refresh token. Existing access JWTs can remain valid for up to 15 minutes after logout.
- Access/refresh cookies use HTTP-only, path-scoped, SameSite-configurable settings and are Secure in production. A separate CSRF cookie is paired with an `x-csrf-token` header on cookie-authenticated writes, refresh, and logout. Unsafe auth and organization requests require an exact Origin match with `WEB_ORIGIN`; CORS is credentialed and allowlisted.
- Auth routes use an IP-based in-memory rate limiter. Multi-instance production deployments need a shared limiter store.
- Organization create/list/get/member routes authorize against database memberships. Creation uses the authenticated user as owner and writes the OWNER membership in the same Prisma transaction. Role changes are OWNER/ADMIN-gated and re-check the actor's membership inside a serializable transaction; only OWNER may grant ADMIN or change another ADMIN, and the organization owner's role cannot change.
- These routes and checks do not implement invitations, membership removal, organization editing, or frontend auth flows; those checklist items remain open.

### Phase 2 focused security review

- Review result: no critical or high-severity issue found in the implemented Phase 2 paths. The regression suite verifies SameSite/path/HttpOnly and production Secure flags; HS256 issuer/audience and 15-minute JWT lifetime; refresh rotation/replay invalidation; one-success/one-rejected concurrent refresh behavior; logout refresh revocation; and the documented fact that an already-issued access JWT remains usable until expiry.
- CSRF uses a readable double-submit cookie plus a constant-time header comparison. All unsafe auth and organization routes require an exact configured Origin, and refresh/logout/organization writes also require CSRF. Missing and mismatched Origin requests are rejected.
- Membership reads are scoped by authenticated user and organization. Role changes re-check actor and target membership in a serializable transaction. The OWNER role is excluded from accepted role input and owner changes are rejected, preventing transfer/removal of the last owner through current routes.
- Remaining production risks: the rate limiter is in-process and IP-based; multi-instance deployments need shared storage and a correctly configured trusted-proxy boundary. Refresh calls must be serialized by clients to avoid a concurrency race triggering replay revocation. Logout does not revoke already issued access JWTs, which can remain valid for up to 15 minutes. Production HTTPS, secret provisioning, cookie domain, and `WEB_ORIGIN` still require deployment configuration and have not been verified in a production environment.

## Delivery and verification

The Phase 1 baseline is install, Prisma schema validation/client generation, API and web type checks, production builds, process startup, health endpoint response, and PostgreSQL Compose startup when the local Docker daemon is available. CI, tests, production Dockerfiles, OpenAPI, deployment configuration, and the complete README belong to later phases per the requested execution boundary.

## Main integration risks

See `TASKS.md` for the working risk register. The most consequential coupling is database migration/client generation, tenant authorization across REST and sockets, cookie/CORS deployment topology, and frontend/API contract drift.
