# Project Status

## Current task: member trash lifecycle and document-number removal

The admin directory now keeps the existing Neon-backed member save flow, removes document-number UI and browser-facing export/projection data, and adds a super-admin-only Trash category. The row-end delete icon moves a member to Trash through the existing soft-delete function. Trash records can be restored or permanently deleted. Permanent deletion uses a durable Neon purge manifest, removes associated private Object Storage objects server-side, and only then deletes the Neon member row; failed cleanup leaves the record in Trash and blocks restore until retried. Status-only admin saves now use a dedicated Neon function and cannot alter document numbers or membership type.

### Changed files

- `components/AdminConsole.tsx` adds Trash navigation, search, pagination, restore/permanent-delete actions, and row-end move-to-trash icons; removes document-number UI.
- `lib/types.ts`, `lib/repository.ts`, and `lib/server/member-directory.ts` add the Neon-backed trash summary contract and lifecycle methods.
- `app/api/admin/members/trash/route.ts`, `app/api/admin/members/[memberId]/restore/route.ts`, and `app/api/admin/members/[memberId]/permanent/route.ts` add authenticated, same-origin, super-admin-only operations.
- `app/api/admin/members/[memberId]/admin-fields/route.ts` now saves only status through Neon.
- `db/migrations/016_member_trash_and_status.sql` adds lifecycle functions and trash indexing; `db/migrations/017_trash_rls_policies.sql` adds the production delete/file-metadata policies; `db/migrations/018_permanent_delete_audit_hardening.sql` keeps storage paths out of audit metadata; `db/migrations/019_purge_state_and_contract_cleanup.sql` adds durable purge state and removes the legacy privileged verification function; `db/neon-schema.sql` is synchronized.
- `tests/db.integration.test.mjs` adds a rollback-safe lifecycle test.

### Verification

- Production Neon migrations `016_member_trash_and_status.sql`, `017_trash_rls_policies.sql`, `018_permanent_delete_audit_hardening.sql`, and `019_purge_state_and_contract_cleanup.sql`: applied successfully.
- Production restricted-runtime schema check: all lifecycle functions exist; direct `UPDATE` and `DELETE` privileges on `public.members` remain false.
- Production transaction-rolled-back lifecycle smoke test: trash, restore, storage-object lookup, and permanent-delete function path passed with zero test objects and no persisted test data.
- Production restricted-runtime contract check: new purge functions exist, the legacy document-number/membership verification function is absent, and direct `UPDATE`/`DELETE` privileges remain false.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm lint`: passed with three existing warnings and no errors.
- `pnpm build`: passed; new Trash, restore, and permanent-delete routes are in the route manifest.
- `git diff --check`: passed with line-ending normalization warnings only.
- `pnpm test:db`: blocked in this environment by Node test-worker `spawn EPERM`; escalation was not approved because the suite writes fixtures and no disposable database target was configured.

### Follow-up

- Run the full database integration suite against a disposable Neon database before the next broad release. Do not run its fixture-writing mode against production.

## Current task: registration membership type and dashboard pie chart

Membership type is now required during registration and is written to Neon at creation time. The admin profile form no longer offers membership type editing; it displays the value captured during registration. The dashboard now shows a Neon-backed pie chart and legend grouped by membership type. Existing records without a value appear as `Unassigned` until they are migrated or re-registered.

### Changed files

- `components/RegistrationWizard.tsx`, `components/wizard/WizardReviewStep.tsx`, `lib/types.ts`, `lib/repository.ts`, `lib/validation.ts`, and `lib/server/registration-payload.ts` add and validate the registration membership-type field.
- `db/migrations/015_registration_membership_type.sql` updates the production registration function; `db/neon-schema.sql` is synchronized.
- `lib/server/member-directory.ts` returns membership-type counts in the admin statistics API.
- `components/AdminConsole.tsx` replaces the visible analytics breakdown with the membership-type pie chart and removes the membership-type editor.
- `app/api/admin/members/[memberId]/admin-fields/route.ts` preserves the stored membership type while saving the remaining admin fields.
- `tests/db.integration.test.mjs` supplies the required membership type to registration fixtures.

### Verification

- `pnpm db:migrate`: applied `015_registration_membership_type.sql` to production Neon.
- Production membership distribution query through `app_runtime_login`: passed and returned `[]` for the fresh database.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm lint`: passed with three existing warnings and no errors.
- `pnpm build`: passed.
- `git diff --check`: passed with line-ending normalization warnings only.

## Current task: member-named storage objects

Finalized storage objects use the member's first, father, and grandfather names from Neon plus the document label: `Name Photo <unique-object-id>.jpg` or `Name Files <unique-object-id>.<ext>`. The database's display filename omits the unique ID (`Name Photo.jpg` / `Name Files.pdf`). Names preserve Unicode, remove control characters and path separators, respect the 120-character metadata limit, and use a fresh object ID per attempt so concurrent retries cannot overwrite or delete the committed object. Finalization rechecks the member name when recording metadata.

### Changed files

- `app/api/storage/finalize/route.ts` derives file naming from the canonical member row, saves the friendly filename to metadata, rechecks the name before the insert, and handles uniqueness conflicts without aborting its transaction.
- `lib/server/member-file-name.ts` sanitizes names and generates collision-resistant display/storage names.
- `tests/storage-file-name.test.mjs` covers photo/form labels, uniqueness, Unicode preservation, and sanitization.

### Verification

- `node --experimental-strip-types tests/storage-file-name.test.mjs`: 5 passed.
- `pnpm exec eslint app/api/storage/finalize/route.ts lib/server/member-file-name.ts tests/storage-file-name.test.mjs`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed.
- Independent security/data review: no remaining blockers. The reviewer confirmed that fresh per-attempt storage keys plus `ON CONFLICT DO NOTHING` prevent concurrent retries from deleting or overwriting the committed object.

## Current task: broader photo input and browser upload fix

Photo selection now accepts standard raster image types, checks file signatures for JPEG, PNG, GIF, WebP, BMP, TIFF, AVIF, and HEIC, then normalizes decoded images to JPEG. Replaced the browser `fetch(data:)` conversion that surfaced as “Failed to fetch” with a validated local base64-to-Blob conversion. SVG and non-image files remain rejected; HEIC/AVIF decoding depends on browser support.

### Changed files

- `components/RegistrationWizard.tsx` accepts `image/*` and converts the compressed JPEG preview to an upload Blob without fetching a data URL.
- `lib/media.ts` recognizes common raster signatures and uses an object URL for decoding and compression.

### Verification

- `pnpm exec eslint components/RegistrationWizard.tsx lib/media.ts`: passed with the existing `<img>` warning in `RegistrationWizard.tsx`.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed.
- `git diff --check`: passed with Git line-ending normalization warnings only.

## Current task: Neon-only member data flow

Removed the browser-backed member repository and registration draft persistence. Registration writes through the existing authenticated Neon route, then reloads the canonical member record from Neon for its receipt. The admin console now reads, filters, updates, verifies, reviews options, exports, and soft-deletes through authenticated server APIs backed by the same Neon database. Added additive RLS-scoped database functions and removed the fake-data seed command.

### Changed files

- `lib/repository.ts`, `lib/types.ts`, `components/RegistrationWizard.tsx`, `components/AdminConsole.tsx`, and `components/MemberEditForm.tsx` remove client persistence and route all member operations through APIs.
- `app/api/admin/members/**`, `app/api/admin/reference-options/route.ts`, `lib/server/member-directory.ts`, and `lib/server/request-json.ts` add bounded, non-cacheable, authenticated Neon operations.
- `db/migrations/013_member_directory.sql` adds general staff edit, super-admin review/verification, soft-delete database policies, and optional contact phone storage. `014_runtime_member_privileges.sql` removes direct table grants from the production login and fixes reviewed-option rejection behavior. `db/neon-schema.sql` is synchronized.
- `scripts/db/seed.mjs`, `db/seed.sql`, and the `db:seed` command were removed; bootstrap no longer claims a fake seeded administrator.
- `SECURITY.md` and `docs/neon-migration.md` document Neon-only member persistence and in-memory-only registration drafts.
- Final hardening also ignores stale admin refresh results, reports CSV failures to staff, removes storage paths from browser member JSON, maps unexpected DB failures to server errors, and makes the consolidated schema transactional through migration 014.

### Verification

- Production Neon migrations `013` and `014` are applied. The post-migration catalog check passed: `app_runtime` and `app_runtime_login` have no direct `UPDATE` or `DELETE` on `public.members`; the member edit and custom-option resolution functions remain executable; the obsolete UUID overload is absent.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm lint`: passed with three existing warnings (two `<img>` notices and one combobox ARIA warning).
- `pnpm build`: passed; all admin member API routes are present in the production route manifest.
- `pnpm lint` and `pnpm build` passed again after the final hardening pass; `pnpm exec tsc --noEmit --incremental false` also passed.
- `git diff --check`: passed (Git reported only line-ending normalization warnings).
- Persistence scan across app, components, lib, scripts, db, docs, README, and SECURITY found no `localStorage`, `sessionStorage`, IndexedDB, mock repository, or seed-data implementation.
- `node --test --test-concurrency=1 --test-isolation=none --import=./scripts/db/load-temp-test-env.mjs tests/db.integration.test.mjs`: 11 passed, 0 failed, 0 skipped against a disposable empty Neon PostgreSQL 18 project. Coverage includes authorization, runtime direct-write denial, registration, edit conflicts, custom-option rejection preserving all seven member values, auth-session revocation, and append-only audit logs.
- The new member-directory projection regression test also passed against the production `app_runtime_login` role in a read-only transaction. This caught and fixed missing child-table `FROM` clauses in the education, spiritual, and professional JSON aggregates; the corrected production query returned 0 records, consistent with the fresh database.
- The isolated test project and generated credentials were deleted after the run; the Neon project list confirmed only the production project and an unrelated existing project remain.
- Commits `8ee0069`, `b8e582d`, and `e39341d` are pushed to Vercel-connected GitHub `main`. Vercel deployment `dpl_Ap54VMo4QHBFr9B5VaZ25HELwshz` is Ready and owns `bolefyportal.vercel.app`. Production checks passed: homepage HTTPS 200, unauthenticated admin API 401, admin sign-in/session/member-list/sign-out 200, empty Neon member total 0, and zero error-level runtime logs for the deployment.

## Current task: fresh production foundation and admin bootstrap

Created a fresh Neon PostgreSQL 18 project in `aws-us-east-2`, applied migrations `001` through `012`, configured a restricted runtime login, provisioned private `member-photos` and `member-forms` buckets, and bootstrapped the initial super-admin through the existing CLI using environment-provided credentials. Created and linked the Vercel `bolefyportal` project to `Hossiy21/felege-yordanos-registration` with `main` as the production branch and Node.js 22.x. Production environment variables are stored in Vercel; secret values are not tracked.

### Changed files

- `app/api/auth/[...path]/route.ts`, `app/auth/sign-in/actions.ts`, and `lib/auth/server.ts` bound login body and credential sizes before parsing and scrypt work.
- `scripts/db/bootstrap-admin.mjs`, `scripts/db/reset-admin.mjs`, `scripts/db/migrate.mjs`, and `scripts/db/load-env.mjs` keep passwords out of command arguments, resolve local env from the repository root, and require verified Neon TLS for remote owner connections.
- `components/EthiopianDatePicker.tsx` aligns one memo dependency with React Compiler inference so the repository-wide lint check completes.
- `README.md`, `SECURITY.md`, and `docs/neon-migration.md` document the environment-only bootstrap path.

### Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- Focused ESLint for auth and DB scripts: passed.
- `node --check` for bootstrap, reset, migration, and env-loader scripts: passed.
- `git diff --check`: passed.
- `pnpm build`: passed after the final script and lint corrections.
- `pnpm lint`: passed with three existing accessibility/image warnings and no errors.
- Neon migrations `001` through `012`: applied successfully over `sslmode=verify-full`.
- Runtime database check: passed; role is non-owner, non-superuser, and non-BYPASSRLS; all 12 migrations exist; active super-admin resolves through the local-auth function.
- Registration write check: passed through `register_staff_member` in a transaction that was rolled back, leaving no test member behind.
- Neon private storage put/get/delete check: passed.
- Admin account bootstrap: completed; password is scrypt-hashed and was not printed.
- Vercel project and GitHub link: created and confirmed; production env names configured without displaying values.
- Vercel production deployment: ready from GitHub `main`; `bolefyportal.vercel.app` is assigned to the deployment.
- Production HTTPS homepage: `curl.exe --silent --show-error --location --head` returned HTTP 200 with Vercel HTTPS/HSTS headers.
- `pnpm test:auth` against production: passed login/session/logout; second role/deactivation test skipped because it requires a second staff fixture.
- Authenticated production `/admin` and `/api/storage/usage`: both returned HTTP 200.
- Recent Vercel production runtime error query (10 minutes): zero records.
- GitHub repository `Hossiy21/felege-yordanos-registration` is connected to Vercel with production branch `main`; the reviewed code was pushed.

### Follow-up

Post-deployment verification for the member directory and mutations is pending in the current task above.

## Current task: center printed profile header

Centered the printed school logo and member identity block so the print header is visually balanced across the page in both browser print and the separate print window.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with Next.js 16.5.3 / webpack after the sandbox-only `spawn EPERM` retry with elevated permissions.

## Current task: polished member profile printing

Improved the member profile print output with a dedicated A4 print layout. The document now has a clear school/member identity header, readable print typography, consistent section cards, compact spacing, and a stable two-column detail layout. The same print rules are applied to both the browser print stylesheet and the separate print window opened by the Print action.

### Changed files

- `components/AdminConsole.tsx` adds the member name/reference to the print header and mirrors the print-specific stylesheet in the print window.
- `app/globals.css` adds the polished A4 print layout and print typography.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint components/AdminConsole.tsx`: passed with the existing `@next/next/no-img-element` warning.
- `pnpm build`: passed with Next.js 16.5.3 / webpack after the sandbox-only `spawn EPERM` retry with elevated permissions.

## Current task: icon-based member actions

Updated the member directory actions to use compact eye and pencil icons. The eye opens a member profile, and the pencil opens that profile directly in edit mode. Desktop rows, mobile cards, and the profile header use accessible labels and hover titles while preserving the existing interaction behavior.

### Changed files

- `components/AdminConsole.tsx` adds direct edit actions and icon-only view/edit controls for desktop, mobile, and the profile header.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint components/AdminConsole.tsx`: passed with the existing `@next/next/no-img-element` warning.
- `pnpm build`: passed with Next.js 16.5.3 / webpack.

## Current task: production auth, registration, and storage hardening

Fixed the production registration blockers found during the live diagnosis. Address hierarchy fields now persist through an authorized database function instead of a direct runtime-role update. Signed storage uploads are allowed by the CSP for the current Neon region, download URL issuance is same-origin protected and non-cacheable, upload finalization binds the staging UUID to the upload ID, and the login rate-limit query verifies the restricted runtime role.

### Changed files

- `db/migrations/012_registration_address_hierarchy_function.sql` adds the address hierarchy policy/function and ownership check.
- `app/api/registration/route.ts` calls the authorized hierarchy function and preserves idempotent retries.
- `next.config.ts` permits the Neon Object Storage origin used by the production project.
- `app/api/storage/download-url/route.ts` adds same-origin protection and `no-store` responses.
- `app/api/storage/finalize/route.ts` rejects staging paths whose UUID does not match `uploadId`.
- `lib/db/server.ts` verifies the runtime role before consuming login rate limits.
- `.env.example` documents the required server-only Object Storage variables.

### Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- Targeted ESLint: passed with the existing `RegistrationWizard.tsx` `<img>` warning.
- `pnpm build`: passed with Next.js 16.5.3 / webpack.
- `git diff --check`: passed.

### Release requirements

- Apply migration `012_registration_address_hierarchy_function.sql` to the production branch with the direct migration/owner connection before deploying this application patch.
- Confirm the Neon storage bucket CORS policy allows the production application origin, `PUT`, `OPTIONS`, and `Content-Type`; the application CSP alone cannot configure bucket CORS.
- Keep `DATABASE_URL` on the restricted `app_runtime` role and keep `MIGRATION_DATABASE_URL` on the direct owner/migration role.

## Current task: address-tree town administration selection

Fixed the address-tree selection flow for imported town administrations such as `Buee Town Administration`, which are represented as `Woreda` nodes in the location data. The selected town administration now fills the city value, clears the woreda value, and clears all related address errors in one state update so a stale red validation state is not retained.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint components/RegistrationWizard.tsx`: passed with the existing `<img>` optimization warning.

## Current task: production registration and Neon Object Storage

Connected the staff registration wizard to the existing PostgreSQL registration function and Neon Object Storage signed-upload flow. Submitting now creates or idempotently retries the database member, uploads the selected compressed photo and/or registration form, finalizes validated private objects, and links them through `member_files`. State-changing registration/storage routes now require same-origin requests; upload staging paths are bound to the staff user and member; finalization is retry-safe and does not delete a committed object when staging cleanup fails.

### Changed files

- `app/api/registration/route.ts` adds the authenticated registration endpoint.
- `app/api/storage/upload-url/route.ts` binds upload tickets to an active member and enforces same-origin requests.
- `app/api/storage/finalize/route.ts` hardens path validation, idempotency, concurrency cleanup, and committed-object safety.
- `lib/server/registration-payload.ts` maps the wizard draft to the existing `register_staff_member` database function.
- `lib/storage/client.ts` performs browser signed uploads and finalization.
- `db/migrations/011_address_hierarchy.sql` and `db/neon-schema.sql` persist the selected region, zone, and location ID.
- `lib/types.ts` records the server-created file ID in stored file metadata.
- `components/RegistrationWizard.tsx` submits to the production endpoint and retains selected binaries only in memory.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- Focused ESLint: passed with the existing `@next/next/no-img-element` warning in `RegistrationWizard.tsx`.
- `pnpm build`: passed with Next.js 16.5.3 / webpack.
- `pnpm test:storage`: test skipped because Object Storage credentials are not configured in this shell.
- `pnpm test:db`: tests skipped because local Postgres is unavailable.
- `pnpm test:auth`: tests skipped because the auth test app fixture is not configured.

### Known limitations

- Historical limitation superseded by the current Neon-only member data flow task above: the admin directory now reads and mutates member records through authenticated Neon APIs.
- A browser refresh loses the in-memory selected binary; the wizard asks the user to select it again before submitting.
- Abandoned staging objects still need an operational cleanup job.
- The database member is created before Object Storage finalization; if a file upload is interrupted, retrying the same submission is idempotent and completes the missing file.

## Current task: rural Ethiopian address validation

Fixed the address validator so a selected rural path such as region → zone → woreda does not incorrectly require a city. City remains required for non-Ethiopian addresses and paths containing a City Administration.

### Changed files

- `lib/validation.ts` detects City Administration nodes in the selected location path before requiring `address.city`.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint lib/validation.ts`: passed.

## Current task: mobile registration stepper and file selection

Updated the registration wizard for small screens so the stepper shows only the active step and the next step; the pair advances with the Next button. File inputs now reset after each selection so the same file can be chosen again, photo capture is mobile-friendly, and form-file validation/read errors are caught and displayed. The form-upload hint now matches the existing 1 MB validation limit.

### Changed files

- `components/RegistrationWizard.tsx` limits mobile step visibility, improves mobile photo/file input behavior, and reports file-read failures.

### Verification

- `git diff --check`: passed.
- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint components/RegistrationWizard.tsx`: passed with the existing `@next/next/no-img-element` warning.
- `pnpm build`: passed with Next.js 16.5.3 / webpack after the sandbox-only `spawn EPERM` retry.

### Known limitation

Historical limitation superseded by the current Neon-only member data flow task above: the wizard keeps draft fields and selected file references in memory only, and submitted member data is reloaded from Neon.

## Current task

Added a super-admin-only Staff Accounts settings view in the admin console. Super admins can create additional staff users through the existing `POST /api/admin/staff` route without changing the database schema or authentication provider. The route now rejects malformed and unknown-role input, hashes before opening the database transaction, limits request size, and returns stable non-sensitive error messages.

## Changed files

- `app/admin/page.tsx` passes the authenticated super-admin capability to `AdminConsole`.
- `components/AdminConsole.tsx` adds accessible Settings navigation, staff account form state and validation, API submission, password confirmation, and success/error feedback.
- `app/api/admin/staff/route.ts` hardens request validation and error redaction while preserving super-admin authorization and scrypt password handling.

## Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with Next.js 16.5.3 / webpack.
- `git diff --check`: passed.
- `pnpm lint`: blocked by the existing React Compiler memoization error in `components/EthiopianDatePicker.tsx`; three unrelated warnings also remain.

## Open issues / next task

- Staff listing, deactivation, role editing, invitations, and password reset are intentionally outside this bounded feature.

## Current task: member editing

Added an in-modal member edit flow for staff users who can access `/admin`. The flow updates account, personal/contact, address, and Gubae scalar fields through the repository with normalization, existing phone/date/field validation, and `updatedAt` optimistic concurrency. Admin-Only Fields remain super-admin-only; education, spiritual, professional, files, custom options, former Gubae contacts, and address verification flags remain read-only or preserved.

### Changed files

- `components/MemberEditForm.tsx` adds the compact edit form, save/cancel UI, validation feedback, and conflict reload action.
- `components/AdminConsole.tsx` integrates Edit/Cancel state, selected-member/list refresh, success feedback, spacing, and non-super-admin read-only Admin-Only Fields.
- `lib/types.ts` adds the editable member input types and repository method contract.
- `lib/validation.ts` adds shared editable-member validation.
- `lib/repository.ts` adds normalized, merge-safe `updateMember` handling for the then-existing local mock path; that path was removed by the current Neon-only member data flow task above.

### Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm build`: passed with Next.js 16.5.3 / webpack.
- `git diff --check`: passed; Git reported only existing LF-to-CRLF normalization warnings.
- `pnpm exec eslint components/MemberEditForm.tsx components/AdminConsole.tsx`: passed with one existing `@next/next/no-img-element` warning in `components/AdminConsole.tsx`.
- `pnpm lint`: still blocked by the pre-existing React Compiler memoization error in `components/EthiopianDatePicker.tsx`; unrelated warnings remain.

### Review corrections

- Gubae attendance `No` now forces family count to zero and the shared validation rejects the invalid combination.
- Editing a location hierarchy clears a stale `locationId`.
- Printing is disabled during edit mode, and closing/cancelling prompts before discarding dirty edits.

### Known limitation

Historical limitation superseded by the current Neon-only member data flow task above: member editing now uses authenticated APIs and database functions with super-admin-only Admin-Only Fields.

The patch passed final review for its original local/mock scope. Its production data path was completed in the current Neon-only member data flow task above.

## Neon migration compatibility fix

Updated `db/migrations/006_local_auth.sql`, `db/migrations/007_local_auth_hardening.sql`, and `db/neon-schema.sql` so the local-auth functions set `app.auth_internal` inside their function bodies instead of using a custom `SET` clause. This avoids Neon SQLSTATE `42501` permission errors while preserving the internal RLS policy behavior.

Verification: `git diff --check` passed. The Neon migration should be rerun against the production owner connection after the previously failed transaction; no destructive reset is required.

## Current task: professional notifications and modal confirmations

Admin success notifications now render as fixed, dismissible top-right toasts instead of taking up space in the dashboard content. Member trash, restore, permanent-delete, and export messages use the shared auto-dismissing toast helper. The remaining native super-admin creation confirmation was replaced with the existing accessible in-app modal, so the admin console has no executable browser `alert()` or `confirm()` calls.

### Changed files

- `components/AdminConsole.tsx` moves the toast to the global admin shell, adds dismiss controls, normalizes member action notifications through `showToast`, and replaces the super-admin account browser confirmation with `ConfirmationModal`.

### Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint components/AdminConsole.tsx`: passed with the existing `@next/next/no-img-element` warning.
- `pnpm build`: passed; all existing app and API routes remain in the production route manifest.
- `git diff --check`: passed with Git line-ending normalization warnings only.
- Native prompt scan across `app`, `components`, and `lib`: no executable `window.alert()`, `window.confirm()`, or `alert()` calls found; remaining matches are comments documenting non-native confirmations.

## Current task: remove redundant verification KPI cards

Removed the Active and Pending verification KPI cards from the admin dashboard. The remaining Total Members and Gubae Attendees cards now share a balanced two-column layout, while the detailed status analytics below remains available.

### Changed files

- `components/AdminConsole.tsx` removes the Active and Pending cards, their unused icons, and the obsolete four-column grid sizing.

### Verification

- `pnpm exec tsc --noEmit --incremental false`: passed.
- `pnpm exec eslint components/AdminConsole.tsx`: passed with the existing `@next/next/no-img-element` warning.
- `pnpm build`: passed; all existing app and API routes remain in the production route manifest.
- `git diff --check`: passed with Git line-ending normalization warnings only.
