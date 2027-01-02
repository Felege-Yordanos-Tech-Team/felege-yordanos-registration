# Project Status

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

### Open issue

The admin dashboard's member directory still uses the browser localStorage repository. Auth, staff role checks, registration writes, and storage routes are database-backed, but the admin member list/edit workflow is not backed by Neon. Do not represent production member-directory database reads/writes as verified until that repository is migrated.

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

- The admin dashboard still uses its existing localStorage repository; this task makes registration and file storage production-backed but does not migrate the full admin read/list/edit repository.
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

The public registration wizard currently uses the browser `localStorage` repository. It stores safe file metadata and small previews in the draft; it does not yet send the selected binary to the Neon Object Storage API. Real server-side file upload needs a separate API-backed registration task.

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
- `lib/repository.ts` adds normalized, merge-safe `updateMember` handling for the MockMemberRepository/localStorage path.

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

Member records currently use the browser `localStorage` repository. The edit flow is therefore suitable for the current local/mock member data path, but it is not a server-enforced authorization boundary. Before production member data is served from Postgres, add an authenticated member API/database function that allows active staff to edit general fields and keeps Admin-Only Fields restricted to super admins.

The patch passed final review for the current local/mock scope and is ready for commit. Production member editing still requires a server/API-backed member repository with database authorization.

## Neon migration compatibility fix

Updated `db/migrations/006_local_auth.sql`, `db/migrations/007_local_auth_hardening.sql`, and `db/neon-schema.sql` so the local-auth functions set `app.auth_internal` inside their function bodies instead of using a custom `SET` clause. This avoids Neon SQLSTATE `42501` permission errors while preserving the internal RLS policy behavior.

Verification: `git diff --check` passed. The Neon migration should be rerun against the production owner connection after the previously failed transaction; no destructive reset is required.
