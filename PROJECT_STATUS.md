# Project Status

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
