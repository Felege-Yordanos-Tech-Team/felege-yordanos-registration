# Project status

Updated: 2027-01-01

## Current scope

This branch replaces the former hosted database/auth integration with Neon Postgres, Neon Object Storage, and Neon Managed Auth. The existing mock UI/repository is intentionally not wired to the new data layer; that is outside this stop point.

## Latest completed task

- Verified the local-only Docker Postgres workflow and documented the production migration boundary. Local migrations, fake seed data, and the database integration suite now run against `localhost:55432`; Neon development Auth/database branches are not required for local Postgres testing.

Verification for this task:

- `docker compose ps`: local `gubaei-postgres-1` is healthy on `localhost:55432`.
- `pnpm db:migrate` with local `MIGRATION_DATABASE_URL`: passed; migration `005_remove_mfa_requirement.sql` applied.
- `pnpm db:seed`: passed; fake-data seed applied.
- `pnpm test:db` with local `DATABASE_URL`: passed; 8 tests passed.

## Previous completed task

- Added `db/neon-schema.sql`, a single paste-ready Neon SQL script containing all five migrations in dependency order inside one transaction. It creates the application tables, RLS policies, database functions, and login-rate-limit support; it does not create Neon Managed Auth users or passwords.

Verification for this task:

- Confirmed the consolidated script contains migrations `001` through `005` in order with one `begin;` and one `commit;`.
- `git diff --check`: passed for the new script and status update.
- The script was not executed against a live Neon database in this workspace.

## Previous completed task

- Updated the development script to invoke Next.js 16 with `--webpack`, matching the existing `webpack()` configuration and allowing `pnpm run dev` to start without the Turbopack configuration error.

Verification for this task:

- `pnpm run dev`: started successfully as `Next.js 16.5.3 (webpack)` and reached `Ready`; the server was stopped manually after startup verification.
- `pnpm exec tsc --noEmit --incremental false`: passed when run in isolation after the build.
- `pnpm lint`: passed with two existing `@next/next/no-img-element` warnings in `components/AdminConsole.tsx` and `components/RegistrationWizard.tsx`.
- `pnpm build`: passed with webpack.

## Earlier completed task

- Removed the saved-draft notice and its unused local draft detection from the public welcome page.
- Allowed the public `/assets` subtree through the Neon Auth proxy so the official logo JPEG is served instead of being replaced by the welcome-page HTML.
- Made the shared logo rendering use explicit responsive sizing, contained image fit, and direct local delivery; the emblem is visible in the header and hero.

Verification for this task:

- Browser check at `http://localhost:3000/`: the emblem renders in the hero and the unfinished-draft notice is absent.
- `pnpm exec tsc --noEmit --incremental false`: passed when run in isolation after the build.
- `pnpm lint`: passed with two existing `@next/next/no-img-element` warnings in `components/AdminConsole.tsx` and `components/RegistrationWizard.tsx`.
- `pnpm build`: passed.
- Direct and optimized logo asset requests both returned `200 image/jpeg`.

Recommended next task: begin the separately scoped Phase 3 registration-wizard and admin-console integration with Neon data.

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
