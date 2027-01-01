# Project status

Updated: 2027-01-01

## Current scope

This branch replaces the former hosted database/auth integration with Neon Postgres, Neon Object Storage, and Neon Managed Auth. The existing mock UI/repository is intentionally not wired to the new data layer; that is outside this stop point.

## Completed

- Created the reversible `neon-migration` branch.
- Added Neon Postgres 18 Docker setup, restricted `app_runtime` role bootstrap, migration locking, and fake-data seed commands.
- Added normalized Neon schema, constraints, indexes, Ethiopian date conversion, transactional registration, idempotency, duplicate warnings, optimistic locking, soft deletion, audit logging, and super-admin staff management functions.
- Added forced RLS using transaction-local `app.user_id`; the runtime role is rejected if it is a superuser, `BYPASSRLS` role, database owner, or public-table owner.
- Added private Neon Object Storage configuration, server-only S3 access, presigned upload/download URLs, real-byte validation, image compression, 1 MB form limit, approximately 300 KB photo target, cleanup, and 80% capacity warning.
- Added Neon-backed login rate limiting and documented the accepted temporary MFA risk in `SECURITY.md`.
- Added staff-only Neon Managed Auth routes, password reset, logout, signed-session Admin plugin calls, active-staff authorization, super-admin staff lifecycle routes, and immediate session revocation on deactivation.
- Removed the former provider's direct packages, middleware, folder, migrations, seed, tests, and source/documentation references. `pnpm-lock.yaml` retains the unavoidable transitive compatibility package shipped by the official `@neon/auth` SDK.
- Added database/Object Storage backup and restore scripts.

## Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm lint`: passed with two existing raw `<img>` warnings in the mock UI.
- `pnpm build`: passed.
- `pnpm db:migrate`: passed against local Docker PostgreSQL 18; all five migrations applied.
- `pnpm db:seed`: passed with fake staff IDs.
- `pnpm test:db`: passed; 8 tests covering permissions, immediate deactivation, idempotency, Gubae invariant, rollback, optimistic concurrency, append-only audit logs, and duplicate-warning behavior.
- `pnpm test:auth`: ran with 2 tests skipped because no Neon dev-branch credentials or deployed app fixture are configured locally; no live login/logout/reset/revocation claim is made.
- Neon dev-branch/Object Storage integration tests: not run because no Neon project credentials or Object Storage credentials are configured in this workspace.

## Remaining limitations

- The existing registration wizard and admin console still use the mock repository; no Phase 3 UI/data integration was started.
- Storage usage is estimated from active `member_files` metadata and must be reconciled with Neon’s project dashboard.
- Daily backup scheduling and restore drills require deployment/operations configuration.
- MFA is intentionally disabled for now and recorded as an accepted risk.
- Live Neon Auth integration tests require a configured Neon dev branch and are not run without credentials. Phase 3 UI/data integration has not started.
