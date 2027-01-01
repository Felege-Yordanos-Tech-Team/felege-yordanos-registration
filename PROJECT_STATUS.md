# Project status

Updated: 2027-01-01

## Current scope

This branch uses Neon Postgres and Neon Object Storage for deployment, with local PostgreSQL authentication modeled on the Arodion workflow. The existing mock UI/repository is intentionally not wired to the new data layer; that is outside this stop point.

## Latest task: compact records pagination

- Replaced the records table's text-only previous/next controls with accessible icon buttons, a clear page indicator, and a visible record range at the bottom of the table. The existing five-record page size and paging behavior are unchanged.

Verification for this task:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `git diff --check`: passed.

## Latest task: dependent Ethiopia location selectors

- Rebuilt `lib/location-tree.ts` from the root `et.xlsx` workbook, preserving its 1,625 active records, IDs, English names, Amharic names, types, and parent IDs.
- Added dependent searchable selectors to the registration address step following the workbook hierarchy: Region → Zone → Woreda, plus Region → City Administration → Sub-City. Addis Ababa and Dire Dawa are handled as the workbook's top-level City Administrations with auto-filled city and no forced zone. Addis uses its 11 direct child `Woreda` rows in the Woreda selector; only rows typed `Sub-City` populate Sub-City, and Dire Dawa correctly has no child options because the workbook has none.
- Replaced the Ethiopia-specific fragmented location fields with a single searchable, expandable Ethiopian Address Tree modeled on `mbf-agency\frontend\components\common\ethiopian-address-selector.tsx`. Selecting any node immediately closes the tree, stores its node ID, shows the formatted path, and synchronizes the existing address fields.
- Child selections clear when a parent changes, country changes clear Ethiopia-specific location values, and Region/Zone appear in the review step.
- Neon address persistence and server-side location-catalog validation remain a separate data-integration task because the current registration wizard still uses the mock repository.

Verification for this task:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with webpack.
- `git diff --check`: passed.
- `pnpm lint`: blocked by the existing React Compiler error in `components/EthiopianDatePicker.tsx:41`; two existing raw `<img>` warnings remain.

## Latest follow-up: print profile output

- Added a print-only school header with the official logo and `ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት` name.
- Print output now isolates the selected member profile, hides admin controls, omits empty profile fields and empty education/spiritual/professional sections, and keeps only filled address values.

Verification for this follow-up:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with webpack.
- `git diff --check`: passed.

## Latest follow-up: isolated member printing

- Changed the profile print action to create a dedicated print document containing only the selected member profile. The admin dashboard, backdrop, surrounding modal shell, and unused page space are no longer part of the print document.
- The dedicated print document waits for profile images before opening the browser print dialog and retains the school header/logo and filled profile sections.

Verification for this follow-up:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with webpack.
- `git diff --check`: passed.

## Latest follow-up: admin profile polish

- Refined the member profile drawer with a compact identity header, member photo/status treatment, lighter admin controls, consistent information cards, and cleaner spacing.
- Removed the duplicate photo block so the profile header carries the member identity cleanly.

Verification for this follow-up:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with webpack.
- `git diff --check`: passed.

## Latest follow-up: centered profile modal

- Changed the member profile from a full-height side drawer to a centered, rounded modal with a constrained scroll area while preserving the print-only layout overrides.

Verification for this follow-up:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with webpack.
- `git diff --check`: passed.

## Latest follow-up: modal field ordering and completeness

- Moved the Admin-only Save Fields panel to the bottom of the centered member modal.
- Expanded the modal summary to include filled registration type, address, education/spiritual/professional dates and locations, uploaded form metadata, and Gubae contacts.

Verification for this follow-up:

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with webpack.
- `git diff --check`: passed.

## Latest task: local PostgreSQL authentication

- Replaced the previous hosted-auth login with local PostgreSQL credentials and revocable HttpOnly sessions.
- Added migrations `006_local_auth.sql` through `009_rate_limit_function_privileges.sql` for scrypt password hashes, session hashes, security-definer auth functions, explicit `PUBLIC` execute revocation, and atomic deactivation revocation.
- Added `pnpm auth:bootstrap` and `pnpm auth:reset`, driven by `ADMIN_EMAIL`, `ADMIN_DISPLAY_NAME`, and `ADMIN_INITIAL_PASSWORD` with a transaction-scoped bootstrap lock.
- Updated the proxy, authorization boundary, sign-in/logout APIs, staff lifecycle, password-reset guidance, and local-auth integration test.
- Current verification note: lint and database tests pass; TypeScript and the production build are blocked by unrelated user UI edits because `app/page.tsx` references removed `SCHOOL_INFO.churchAffiliationEn`.

Verification for this task:

- `pnpm exec tsc --noEmit --incremental false` — passed.
- `pnpm lint` — passed with two existing `<img>` warnings.
- `pnpm db:migrate` — passed; migration `006_local_auth.sql` applied to local Docker PostgreSQL.
- `pnpm build` — passed with webpack.
- `pnpm test:db` — blocked in the sandbox by Windows `spawn EPERM`; rerun with process-spawn permission.
- `pnpm test:auth` — requires a running app and operator-controlled local auth fixture.

## Latest completed task

- Verified the local-only Docker Postgres workflow and documented the production migration boundary. Local migrations, fake seed data, and the database integration suite now run against `localhost:55432`; Neon development Auth/database branches are not required for local Postgres testing.

Verification for this task:

- `docker compose ps`: local `gubaei-postgres-1` is healthy on `localhost:55432`.
- `pnpm db:migrate` with local `MIGRATION_DATABASE_URL`: passed; migration `005_remove_mfa_requirement.sql` applied.
- `pnpm db:seed`: passed; fake-data seed applied.
- `pnpm test:db` with local `DATABASE_URL`: passed; 8 tests passed.

## Previous completed task

- Added `db/neon-schema.sql`, a single paste-ready Neon SQL script containing all seven migrations in dependency order inside one transaction. It creates the application tables, RLS policies, local-auth credentials/session tables, database functions, and login-rate-limit support.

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
- Allowed the public `/assets` subtree through the authentication proxy so the official logo JPEG is served instead of being replaced by the welcome-page HTML.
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
- Added PostgreSQL-backed login rate limiting and documented the accepted temporary MFA risk in `SECURITY.md`.
- Added staff-only local-auth routes, operator-managed password reset, logout, active-staff authorization, super-admin staff lifecycle routes, and immediate session revocation on deactivation.
- Removed the former provider's direct packages, middleware, folder, migrations, seed, tests, and source/documentation references.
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
- Local auth integration tests require a running app and operator-controlled credentials. Phase 3 UI/data integration has not started.
