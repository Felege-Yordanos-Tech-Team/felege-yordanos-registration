# Security and operations

This document describes the current Neon boundary. The registration wizard and admin console remain mock-data UI until the explicitly deferred Phase 3 integration; do not enter real member data yet.

## Identity and access

- Authentication is Neon Managed Auth through `@neon/auth`; public sign-up is disabled in `neon.ts`.
- A valid Neon session is necessary but not sufficient. Every server request re-checks `staff_profiles.active` and active `user_roles` inside a transaction. Accounts absent from that table, or deactivated there, have no application access.
- Roles are `super_admin` and `data_entry`. Only `super_admin` may add/deactivate staff, set member status, membership type, document number, approve custom options, export data, or delete softly.
- Deactivation changes the staff row first, so access is blocked immediately even if external session revocation is temporarily unavailable. The route then calls Neon Auth `revokeUserSessions`; a failure is returned for immediate operational retry.
- Sessions use Neon Auth's short-lived session JWT behavior and a five-minute server cookie cache (`sessionDataTtl: 300`). Logout calls Neon Auth `signOut`.
- MFA for `super_admin` is intentionally disabled. This is an accepted risk until Neon Managed Auth provides the required MFA flow or an approved managed alternative is selected.

## Managed Auth configuration

Set `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` (at least 32 random characters), and `APP_URL` in the deployment secret store. Configure the trusted production origin in Neon Managed Auth. Do not expose these values to the browser.

Password reset uses Neon Managed Auth's `requestPasswordReset` and `resetPassword` APIs. Neon provides a shared email provider for development/testing; production should configure a verified custom SMTP provider in Neon Console (Managed Auth > email provider) or with `neon neon-auth config email-provider update`. The current Neon documentation does not publish a numeric password-reset email quota; treat shared-provider capacity as a development limit, apply the application login/reset rate limits, and monitor delivery/provider errors. `revokeSessionsOnPasswordReset` is enabled. The deployment must configure the sender domain, SMTP credentials, trusted origin, and redirect URL before staff onboarding.

The app does not use a broad Neon API key at runtime. Admin plugin calls run through the signed-in `super_admin` session. The only bootstrap exception is a one-time operator action to create the first Managed Auth administrator and matching staff row before any signed-in administrator exists; use a project-scoped Neon Console/CLI credential only for that action, never store it in the app, and revoke/rotate it afterward.

## Database boundary

- Runtime queries use the restricted `app_runtime` role, not the owner and not a service/broad API key.
- Each transaction sets `app.user_id`; forced RLS policies derive authorization from the active staff row and role. Privileged operations are database functions with explicit role checks.
- Member saves use one transaction, an idempotency key, optimistic version checks, duplicate warnings without blocking, and append-only audit entries. No personal data is written to logs.
- Document numbers are unique when present and assigned only by `super_admin`; the database-generated reference code is separate.
- Soft deletion is `super_admin` only and is audited.

## Files

Neon Object Storage buckets are private. The server validates real file signatures and final sizes, re-encodes images, and issues short-lived signed upload/download URLs only after authorization. Photos target approximately 300 KB. Images are accepted up to 10 MB before compression; membership-form images are limited to 1 MB after processing and PDFs to 1 MB with no compression. Oversized PDFs are rejected with a clear message. Failed image compression is rejected and the user must choose another file.

Usage is estimated from active `member_files` metadata and warns `super_admin` at 80% of the 5 GB budget; reconcile it with the Neon project dashboard because metadata is not billing truth.

## Rate limiting and monitoring

Login attempts are limited by the application to five attempts per email/IP key in a 15-minute window, with a 15-minute block. Neon Managed Auth's public numeric login-limit contract is not relied on. Reset requests should use the same server-side limiter before production exposure. Alert on repeated failures, reset-provider errors, storage-capacity warnings, session-revocation failures, and database backup failures.

## Backups and recovery

Run daily `pg_dump` backups with `scripts/backup-database.ps1` and separately back up private Object Storage with `scripts/backup-storage.ps1`. Restore both into a disposable database/branch and storage location with the matching restore scripts, run migrations and permission tests, then reconcile every restored object with `member_files` before switching traffic. PITR is not enabled yet.

## Verification status

Local Docker PostgreSQL permission, concurrency, idempotency, rollback, audit, and duplicate-warning tests are required before commit. Live Neon Auth login, logout, reset email, managed-role, and session-revocation tests require a configured Neon dev branch and are skipped when those credentials are absent; skipped tests must be reported as skipped, never as passed.
