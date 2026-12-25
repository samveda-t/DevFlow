# DevFlow implementation checklist

Status: Phase 1 is complete. Phase 2 authentication and organization/membership foundations are implemented and verified; remaining Phase 2 items are listed unchecked. A checked item means the work exists and has been verified.

## Phase 1 — Workspace and application foundation

- [x] Inspect the workspace and available local toolchain.
- [x] Document the six-phase plan and initial architecture decisions.
- [x] Configure npm workspaces for `apps/web`, `apps/api`, and `packages/shared`.
- [x] Add repository defaults, environment example, and root development scripts.
- [x] Add PostgreSQL development service and persistent volume in Docker Compose.
- [x] Define the initial normalized Prisma schema for all specified domain entities.
- [x] Generate Prisma Client and verify the schema.
- [x] Add API TypeScript configuration, Express app, and startup entry point.
- [x] Implement and verify the versioned API health endpoint.
- [x] Add React, TypeScript, and Vite app with a minimal functioning landing screen.
- [x] Install dependencies and produce a lockfile.
- [x] Run frontend/API type checks and production builds.
- [x] Verify API and frontend startup.
- [x] Start PostgreSQL through Compose and verify container health (`healthy`).
- [x] Generate the initial SQL migration from the Prisma schema.
- [x] Apply the initial migration through Prisma and verify database connectivity (completed in Phase 1 follow-up).
- [x] Update this checklist with actual verification outcomes.

## Phase 2 — Authentication and organizations

- [x] Implement registration, login, logout, refresh rotation, and current-user endpoints.
- [x] Hash passwords with Argon2id and store only hashed refresh tokens; use HTTP-only cookies and CSRF protections.
- [x] Add authentication middleware and consistent authentication errors.
- [x] Implement organization creation, listing, and retrieval with server-side membership scoping.
- [x] Create the owner's OWNER membership atomically with organization creation.
- [x] Implement membership roles and server-side organization authorization.
- [x] Implement member listing and owner/admin role updates with escalation protections.
- [ ] Implement organization update, member removal, and invitations.
- [ ] Add invitation token expiry/status validation and documented development delivery flow.
- [ ] Add login/registration and initial organization UI flows.
- [x] Add Phase 2 API integration tests, type checks, and production builds; record outcomes.

## Phase 3 — Projects, tasks, and resource authorization

- [ ] Implement project create/read/update/archive or delete operations.
- [ ] Scope every project operation to an authorized organization member and role.
- [ ] Implement task CRUD, assignment, filtering, sorting, search, and pagination.
- [ ] Validate assignees against organization membership and project scope.
- [ ] Define and enforce task permission rules for each role.
- [ ] Add project and task pages/forms with loading, empty, and error states.
- [ ] Add phase-relevant tests, type checks, linting, and builds; record outcomes.

## Phase 4 — Dashboard, Kanban, comments, and activity

- [ ] Build dashboard summaries from persisted project/task data.
- [ ] Implement accessible Kanban drag/drop, keyboard alternative, and persisted ordering.
- [ ] Implement optimistic board updates with rollback on API failure.
- [ ] Implement comments with author ownership rules.
- [ ] Record required project/task/comment/member activity as immutable events.
- [ ] Add activity and task detail UI.
- [ ] Add phase-relevant tests, type checks, linting, and builds; record outcomes.

## Phase 5 — Realtime, notifications, and analytics

- [ ] Add authenticated Socket.IO connections and organization/resource room authorization.
- [ ] Persist and emit assignment, status, comment, and invitation notifications.
- [ ] Implement notification list, read, and read-all APIs and UI.
- [ ] Implement database-backed analytics queries and overview API.
- [ ] Add analytics dashboard charts from actual API data.
- [ ] Add phase-relevant tests, type checks, linting, and builds; record outcomes.

## Phase 6 — Quality, security, operations, and documentation

- [ ] Complete backend unit and integration coverage, including tenant isolation and failures.
- [ ] Complete frontend component and Kanban tests and Playwright end-to-end flow.
- [x] Review authentication, authorization, validation, rate limiting, headers, and secrets handling; see the Phase 2 security review below.
- [ ] Add production Dockerfiles and a complete Docker Compose development workflow.
- [ ] Add GitHub Actions for install, lint, type checks, tests, and builds.
- [ ] Complete API/OpenAPI documentation and developer README/runbook.
- [ ] Verify clean install, migrations, seed, tests, Docker setup, and production builds.
- [ ] Document known limitations and deployment instructions without claiming an unverified deployment.

## Dependencies and integration risks

- Prisma schema changes must be migrated before API features use new fields; generated client types must stay in sync with migrations.
- Prisma 6 is selected for its established `schema.prisma` datasource workflow. A future major upgrade may require generator/configuration changes.
- Cookie auth now uses an allowlisted `WEB_ORIGIN`, credentialed CORS, HTTP-only scoped cookies, configurable SameSite, production-forced Secure, exact required Origin validation, and a CSRF double-submit token. The frontend must send credentials and the CSRF header; production proxy/origin settings still require deployment-specific configuration.
- Organization roles are tenant-scoped. Every query and Socket.IO room join must check membership on the server to prevent cross-organization data access.
- Invitation delivery has no provider credentials. Phase 2 must use an explicit local link workflow or a configured mail adapter and must not claim delivery otherwise.
- Shared package exports and API response shapes can drift if duplicated; use shared schemas/types where stable, but keep server authorization and validation authoritative.
- Drag-and-drop, optimistic ordering, and concurrent edits can race; define stable ordering semantics and rollback behavior before implementing the board.
- PostgreSQL availability is external to app compilation. Compose health checks and migration timing must be handled before API readiness checks depend on it.
- Current installed Node is v25. Keep the package engine requirement explicit and verify selected package support before CI/deployment runtime is chosen.
- External service features (email, hosting) require real credentials/configuration and remain unconfigured until supplied.
- The initial dependency install reported four high advisories; the Phase 1 follow-up applied tested scoped Prisma overrides and the current `npm audit` reports zero vulnerabilities. See the Phase 1 follow-up record for the remaining exact-pin caveat.

## Phase 1 verification record (at initial handoff)

- `npm install`: passed; 280 packages added, lockfile created; npm reported four high severity advisories.
- `npm run db:validate`: passed; Prisma schema valid.
- `npm run db:generate`: passed after granting Prisma access to its engine cache outside the workspace.
- `npm run typecheck`: passed for API, web, and shared package.
- `npm run build`: passed for API and web production bundles.
- `npm run dev`: both API and Vite started successfully with local bind permission.
- `GET http://127.0.0.1:4000/api/v1/health`: HTTP 200 with `status: ok` JSON.
- `GET http://127.0.0.1:5173/`: HTTP 200.
- `docker compose up -d postgres`: unable to connect to the local Docker daemon socket; PostgreSQL runtime and migrations were not verified.

## Focused pre-Phase 2 review (2026-12-17)

- Docker CLI 29.7.2 and Compose 5.3.1 are installed. `docker desktop start` succeeded; the Docker daemon became reachable with elevated local access.
- `docker compose up -d postgres` succeeded. The `postgres:16-alpine` container reports healthy, and `pg_isready` reports accepting connections.
- `docker compose config --quiet` passed. Container-local `psql` authenticated as `devflow` and selected database `devflow` successfully.
- Initial SQL was generated at `apps/api/prisma/migrations/20261217110000_init/migration.sql`; PostgreSQL currently has no tables, confirmed with `\dt`.
- `npm run db:migrate` and `npm run db:deploy` both failed with `Error: Schema engine error:` and no detail. A direct Prisma Client `SELECT 1` against `127.0.0.1:5432` failed with `PrismaClientInitializationError: User was denied access on the database (not available)`. The Prisma database connection and migration tracking are therefore not verified; migration is not marked applied.
- `npm audit` reported four high advisories in two transitive Prisma CLI dependencies. `prisma@6.19.0 -> @prisma/config@6.19.0 -> deepmerge-ts@7.1.5` is affected by GHSA-ggr8-5vv4-36mx (recursive graph stack exhaustion; fixed in deepmerge-ts 8.0.0). The same path to `effect@3.18.4` is affected by GHSA-38f7-945m-qr2g (AsyncLocalStorage context contamination; fixed in 3.20.0) and GHSA-7589-6fvf-x4pw (template-literal schema ReDoS; fixed in 3.22.1). npm counts four advisories across these two packages.
- `npm audit fix --dry-run` found no non-forced remediation and says its fix requires Prisma 7.10.1, a breaking major update. Prisma 6.19.3 is the latest 6.x patch returned by npm metadata, but its `@prisma/config` still pins `deepmerge-ts@7.1.5` and `effect@3.21.0`; it leaves at least the deepmerge-ts and Effect ReDoS advisories. No dependency changes were made. A deepmerge-ts 8 override would cross a transitive major boundary and was not assumed safe without compatibility evidence. The Effect override to 3.22.1 may be semver compatible but was not tested against Prisma's pinned integration, so it was not applied.
- Re-run after the migration script and SQL file additions: `npm run db:validate`, `npm run typecheck`, and `npm run build` all passed. `docker compose config --quiet` passed. The four npm advisories remain.

## Phase 1 follow-up verification (2026-12-18)

### Database configuration and root cause

- `.env.example` and the ignored local `.env` now agree on host `localhost`, port `5434`, database `devflow`, and user `devflow`. Their configured passwords match; values are intentionally not recorded here. `docker-compose.yml` maps host `5434` to container `5432`; Compose uses the same configured database name/user/password.
- The Prisma schema reads `DATABASE_URL`; there is no `prisma.config.ts`. Prisma CLI does not discover the root `.env` from the API workspace by itself. All root DB scripts explicitly inject it with `dotenv-cli -e .env`, which was confirmed by successful Prisma commands reporting port 5434.
- Root cause: a host-installed PostgreSQL process owned `localhost:5432`, and another Docker project already occupied `5433`. The first host `psql` probe at 5432 reached the host PostgreSQL and failed with `FATAL: role "devflow" does not exist`. Container-local authentication was successful. After checking listeners, DevFlow was moved to free host port 5434 without changing database credentials.
- Host `psql` using the configured URL at port 5434 succeeded and returned the expected current user/database. The Compose service is healthy.

### Migration status

- `npm run db:validate`: passed.
- `npm run db:generate`: passed with Prisma Client 6.19.0.
- `npm run db:migrate -- -- --name init`: passed; applied `20261217110000_init` and generated Prisma Client.
- `npm run db:status`: passed; one migration found and database up to date.
- PostgreSQL contains all ten application tables (`User`, `Organization`, `Membership`, `Invitation`, `Project`, `Task`, `Comment`, `Activity`, `Notification`, `RefreshToken`) plus `_prisma_migrations` (11 total).
- `docker compose config --quiet` passed. `docker compose ps` reports healthy, published as host port 5434 to container port 5432.

### npm advisory evaluation and compatibility

- Baseline `npm audit`: four high advisories across `deepmerge-ts <8.0.0` (GHSA-ggr8-5vv4-36mx) and `effect <=3.22.0` (GHSA-38f7-945m-qr2g; GHSA-7589-6fvf-x4pw), via `prisma@6.19.0 -> @prisma/config@6.19.0`.
- npm's remediation required Prisma 7.10.1, a breaking major update. Instead, scoped overrides were tested: `deepmerge-ts@8.0.2` and `effect@3.22.1`, scoped only beneath Prisma's `@prisma/config`.
- Because this workspace has no Git repository, rollback was preserved by copying the baseline root `package.json` and `package-lock.json` to `/private/tmp/devflow-audit-baseline-20261218/`. Compatibility was first tested in an isolated copy, then the tested lockfile was installed in the workspace with `npm ci`.
- In both the isolated copy and main workspace, Prisma validation, Prisma Client generation, `migrate dev` (database already in sync), migration status, API build, web build, and TypeScript checks passed. The isolated post-override `npm audit` and the final main-workspace `npm audit` each reported zero vulnerabilities.
- `npm ls @prisma/config deepmerge-ts effect --all` exits 1 with `ELSPROBLEMS` because the override versions intentionally differ from the exact versions declared by `@prisma/config` (`7.1.5` and `3.18.4`). Prisma CLI behavior covered by the requested validation/generation/migration checks passed; this upstream exact-pin mismatch remains an explicit compatibility caveat to revisit when Prisma updates its dependency declarations.

### Exact verification commands and results

- `npm audit` before overrides: exit 1, four high advisories; after overrides in isolated copy and main workspace: exit 0, `found 0 vulnerabilities`.
- `npm install` in isolated override copy: passed, zero vulnerabilities.
- `npm ci` in main workspace with tested lockfile: passed, zero vulnerabilities.
- `npm run db:validate`: passed before and after overrides.
- `npm run db:generate`: passed before and after overrides.
- `npm run db:migrate -- -- --name init`: first failed before the port fix; then passed and applied the initial migration; repeat after overrides passed with “Already in sync”.
- `npm run db:status`: passed; database up to date.
- `npm run typecheck`: passed in isolated and main workspaces.
- `npm run build`: passed in isolated and main workspaces; Vite production build succeeded.
- `docker compose config --quiet`: passed.
- `docker compose up -d postgres`: at host port 5433 failed because another project already used that port; after changing to free port 5434 it passed.
- Host authentication probe at port 5432: failed against the host PostgreSQL listener because the configured role was absent there. Probe at port 5434: passed against DevFlow's container; password was not printed.
- Table inventory query: passed, 11 tables including the migration ledger.

### Remaining blockers and scope

- No database or npm audit blocker remains. Keep the Prisma-scoped overrides under review because npm marks their exact-pinned dependency ranges invalid even though the requested Prisma operations and application checks pass.
- At the time of this Phase 1 review, Phase 2 had not started; that historical status is superseded by the Phase 2 implementation record below.

## Phase 2 implementation record (2026-12-18)

### API routes implemented

- `POST /api/v1/auth/register` — validates name/email/password, creates a user, hashes with Argon2id, and sets session cookies.
- `POST /api/v1/auth/login` — verifies credentials and creates a session; invalid email/password share one response.
- `POST /api/v1/auth/refresh` — validates and rotates the opaque refresh token, stores only its SHA-256 hash, and revokes active sessions on reuse of an already-rotated token.
- `POST /api/v1/auth/logout` — revokes the current refresh token and clears auth/CSRF cookies.
- `GET /api/v1/auth/me` — requires a valid access cookie and returns a safe user profile.
- `POST /api/v1/organizations` — requires authentication and CSRF validation; ignores client-supplied owner/role fields and creates the organization plus OWNER membership in one Prisma transaction.
- `GET /api/v1/organizations` — lists only organizations where the authenticated user has a membership.
- `GET /api/v1/organizations/:organizationId` — returns details only to an organization member; non-members receive 404.
- `GET /api/v1/organizations/:organizationId/members` — lists safe member profiles only after membership authorization.
- `PATCH /api/v1/organizations/:organizationId/members/:userId` — OWNER/ADMIN only; only OWNER can grant ADMIN or alter another ADMIN, and the organization owner's role is immutable.

### Security decisions

- Argon2id password hashes; password hashes never appear in API output.
- Fifteen-minute HS256 access JWT is stored only in an HTTP-only cookie. Secret comes from `AUTH_ACCESS_TOKEN_SECRET` (minimum 32 bytes), not source code. The local ignored `.env` uses a generated secret; `.env.example` leaves it blank and requires setup.
- Thirty-day opaque refresh tokens are stored only as SHA-256 hashes in `RefreshToken`; refresh rotates atomically. Reuse of a revoked token revokes the user's remaining refresh sessions. Logout revokes the current refresh token; an already-issued access JWT remains valid for at most its 15-minute lifetime.
- Access and refresh cookies are HTTP-only, SameSite-configurable, path-scoped, and Secure in production. A separate non-HTTP-only CSRF cookie is compared in constant time to `x-csrf-token` for cookie-authenticated mutations/refresh/logout. Unsafe auth and organization requests validate a supplied Origin; CORS allows only `WEB_ORIGIN` with credentials.
- Authentication routes share an IP-based 30-request/15-minute rate limit. The current limiter uses in-process memory; production multi-instance deployments need a shared store.
- Zod validates request bodies/IDs; `helmet`, JSON size limits, `Cache-Control: no-store`, centralized non-leaking errors, and generic invalid-login responses are applied. Error logs intentionally omit exception text.
- Organization IDs are always checked against the caller's database membership. Caller-provided roles are never used to authorize operations. Organization creation strips unknown body fields and derives owner identity from the authenticated session.

### Tests, migrations, and verification results

- `apps/api/src/test/auth-organizations.test.ts`: initially contained 9 integration tests; the focused review expanded coverage to 12 tests.
- `npm run test --workspace=@devflow/api`: passed after enabling required localhost access, 1 test file and 12 tests. The initial sandboxed attempt failed because the runner could not bind its local listener or reach PostgreSQL; the rerun with localhost access passed.
- `npm run typecheck`: passed for API (including tests), web, and shared package.
- `npm run build`: passed for API and web; API production build excludes test sources.
- `npm run dev`: API and Vite both started; live checks returned health HTTP 200, unauthenticated `/auth/me` HTTP 401, and frontend HTTP 200. Both processes were stopped after the check.
- `npm run db:validate`, `npm run db:generate`, and `npm run db:status`: passed; Prisma reports the existing initial migration applied and database up to date.
- No Phase 2 schema change was required; the existing `RefreshToken`, `Membership`, and `Organization` schema/migration were reused.
- `npm audit`: passed, zero vulnerabilities; the Phase 1 Prisma-scoped overrides remain in place.

### Remaining Phase 2 work and risks

- Organization updates, member removal, invitation creation/acceptance/revocation, invitation delivery workflow, and authenticated frontend forms are not implemented.
- The auth limiter is process-local; multiple API instances need shared rate-limit storage.
- Frontend requests must use `credentials: "include"` and send the CSRF cookie value as `x-csrf-token` on protected mutations. The UI integration is pending.
- Configure a production secret, HTTPS, `COOKIE_SECURE=true`, and deployment-specific `WEB_ORIGIN`; no production deployment has been verified.
- The existing Prisma overrides pass the requested audit and Prisma checks, but `npm ls` still reports exact upstream pin mismatches for the overridden transitive packages; retain and revisit them when Prisma updates its dependency declarations.

## Phase 2 focused security review (2026-12-19)

### Findings and fixes

- **Medium, production operations:** auth rate limiting is per-process and IP-based. It is effective in the single-process test/development setup but does not coordinate across API replicas. Use shared storage and configure trusted proxy handling correctly before multi-instance deployment.
- **Low, session behavior:** access JWTs are stateless; logout revokes refresh but a copied access token continues to authorize requests until its 15-minute expiry. This is tested and documented. Immediate access-token revocation requires a denylist/session-version design.
- **Low, refresh concurrency:** rotation is atomic and replay detection revokes remaining user refresh sessions. Two simultaneous requests with the same refresh token yield no more than one successful response; replay detection may revoke the replacement too. Clients should serialize refresh calls. A regression test verifies one 200 and one 401, with no more than one active session remaining.
- No critical/high issue was found in the reviewed Phase 2 surface. Cookie flags/production Secure behavior, secret minimum length, JWT verification constraints, Origin/CSRF checks, tenant scope, role escalation protection, and owner immutability have direct test evidence. This is not a production penetration test or deployment audit.

### Review of the original nine tests

- Registration: Argon2id stored hash, no hash in profile, no refresh token in JSON, production Secure plus HttpOnly/SameSite/path cookie attributes, JWT issuer/audience/expiry.
- Login: successful credentials and generic 401 response for wrong password and unknown email.
- Refresh/replay: replacement differs, prior hash revoked, replacement hash active, replay rejected and active refresh sessions revoked.
- Logout: refresh row revoked and replay rejected; copied access JWT remains usable, verifying the documented 15-minute logout limitation.
- `/me`: anonymous request gets 401 and authenticated request returns a safe profile.
- Origin/CSRF: unexpected or absent Origin is rejected; a mutation without CSRF header is rejected.
- Organization creation: caller-supplied owner/role is ignored and creator gets persisted OWNER membership.
- Tenant isolation: membership-scoped list/detail/member routes return no foreign organization data; nonmembers get 404. A regression assertion also tries a cross-organization role update and verifies 404 plus unchanged OWNER role.
- Role authorization: developer denied; owner can change a developer to MANAGER; owner role change rejected; ADMIN cannot grant ADMIN.
- Three new tests cover simultaneous refresh, undersized JWT secret configuration, and the 30-request authentication limiter.

### Verification after review

- `npm run test --workspace=@devflow/api`: **passed**, 12/12 tests, 1 file. The first sandbox-restricted attempt failed before application behavior was tested (`listen EPERM` and inaccessible localhost PostgreSQL); the localhost-enabled rerun passed.
- `npm run typecheck`: **passed** for API, web, and shared workspaces.
- `npm run build`: **passed** for API and web; Vite production bundle generated.
- `npm run db:validate`: **passed**, Prisma schema valid.
- `npm run db:status`: **passed**, one existing migration found and database schema up to date.
- `npm audit`: **passed**, zero vulnerabilities; Prisma-scoped `deepmerge-ts` and `effect` overrides unchanged.
- Missing Origin is now explicitly rejected on all routes using `enforceOrigin`; regression test added. No schema or dependency change was made.

### Remaining production limitations

- Use shared rate-limit storage across replicas and set `trust proxy` only for the actual trusted proxy topology.
- Serialize client refresh attempts; concurrent reuse can trigger fail-closed session revocation.
- Access JWT revocation is bounded by its remaining 15-minute TTL after logout.
- Production secret, HTTPS, secure cookie domain/SameSite behavior, and `WEB_ORIGIN` need deployment-specific configuration and verification.
- No changes to Prisma overrides, dependency major versions, or database schema were made.
