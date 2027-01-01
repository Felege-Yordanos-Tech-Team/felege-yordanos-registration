# Project status

Updated: 2027-01-01

## Completed

- Initialized Git and committed the baseline as `88563ae`.
- Added `.gitignore` coverage for all `.env*` files and generated `.aistudio` artifacts.
- Fixed the mobile hook lint error in commit `6dee3af`.
- Added official Supabase SSR/browser dependencies.
- Added Supabase foundation migrations for roles, staff profiles, lookup options, date helpers, and reference-code sequence.
- Added normalized member, address, education, spiritual education, professional, contacts, Gubae RSVP, custom-option, file, and audit tables.
- Added RLS policies, role helpers, private Storage buckets/policies, transactional registration RPC, MFA-protected verification/soft-delete RPCs, and permission-test scaffolding.
- Disabled anonymous access to `/admin` and `/register`; both require an active Supabase staff session when configured and show a safe unavailable gate otherwise.

## Verification

- `pnpm lint`: passed with two existing raw `<img>` warnings.
- `pnpm exec tsc --noEmit --incremental false`: passed after foundation changes.
- `pnpm build`: passed; dynamic staff/auth and upload route boundaries compiled successfully.
- Supabase CLI/database migration execution: unavailable in this workspace; `supabase` CLI is not installed and no project credentials are configured.
- SQL permission tests: added but not executed against a live Supabase database.

## Current limitations

- The existing UI still uses the mock repository; Phase 3 must wire it to the registration RPC and server-side member services.
- Added the signed upload URL and finalization route boundaries, including server-side byte validation, image re-encoding, idempotency binding, and cleanup. The existing UI is not wired to these routes until Phase 3.
- Staff provisioning, MFA enrollment, and backup scheduling are Supabase-host configuration tasks. Daily backups are required; PITR remains disabled by decision.

## Next authorized task

Phase 3: integrate the existing wizard and admin console with authenticated server services, signed upload URLs, final file validation/re-encoding, server pagination, and end-to-end permission/concurrency tests.

