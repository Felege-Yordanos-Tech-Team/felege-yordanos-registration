# Project status

Updated: 2027-01-01

## Current scope

This branch migrates relational data from Supabase Postgres to Neon Postgres and file bytes to private Neon Object Storage. Supabase Auth remains unchanged. The existing mock UI/repository is intentionally not wired to the new data layer; that is outside this stop point.

## Completed

- Created the reversible `neon-migration` branch.
- Added Neon Postgres 18 Docker setup, restricted `app_runtime` role bootstrap, migration locking, and fake-data seed commands.
- Added normalized Neon schema, constraints, indexes, Ethiopian date conversion, transactional registration, idempotency, duplicate warnings, optimistic locking, soft deletion, audit logging, and super-admin staff management functions.
- Added forced RLS using transaction-local `app.user_id`; the runtime role is rejected if it is a superuser, `BYPASSRLS` role, database owner, or public-table owner.
- Added private Neon Object Storage configuration, server-only S3 access, presigned upload/download URLs, real-byte validation, image compression, 1 MB form limit, approximately 300 KB photo target, cleanup, and 80% capacity warning.
- Added Neon-backed login rate limiting and documented the accepted temporary MFA risk in `SECURITY.md`.
- Added database/Object Storage backup and restore scripts.

## Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm lint`: passed with two existing raw `<img>` warnings.
- `pnpm build`: passed.
- `pnpm db:migrate`: passed against local Docker PostgreSQL 18; all four migrations applied.
- `pnpm db:seed`: passed with fake staff IDs.
- `pnpm test:db`: passed; 5 tests covering permissions, idempotency, Gubae invariant, rollback, optimistic concurrency, and append-only audit logs.
- Neon dev-branch/Object Storage integration tests: not run because no Neon project credentials or Object Storage credentials are configured in this workspace.

## Remaining limitations

- The existing registration wizard and admin console still use the mock repository; no Phase 3 UI/data integration was started.
- Storage usage is estimated from active `member_files` metadata and must be reconciled with Neon’s project dashboard.
- Daily backup scheduling and restore drills require deployment/operations configuration.
- MFA is intentionally disabled for now and recorded as an accepted risk.
