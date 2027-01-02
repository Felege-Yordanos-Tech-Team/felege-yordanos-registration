# Security and operations

Member records are persisted only in Neon PostgreSQL. Registration and admin flows call authenticated server APIs; browser storage and mock member repositories are not used. Registration drafts and selected upload files remain in memory until submission.

## Identity and access

- Authentication is local PostgreSQL authentication. Staff email addresses and salted scrypt password hashes are stored in public.auth_credentials; plaintext passwords are never stored.
- Every protected server request validates the HttpOnly gubae_session cookie, the active staff_profiles row, and active user_roles inside a transaction.
- Roles are super_admin and data_entry. Only super_admin may add/deactivate staff, set member status, approve custom options, export data, move members to Trash, restore them, or permanently delete them. Membership type is captured at registration and is not editable from admin.
- Sessions are random bearer tokens whose SHA-256 hashes are stored in PostgreSQL. Cookies are HttpOnly, SameSite=Lax, and expire after four hours. Logout and deactivation revoke sessions.
- MFA is intentionally disabled and remains an accepted risk.

## Bootstrap and password recovery

Set these server-only variables in `.env.local` for local setup, or in the operator's secure environment for production. Do not pass passwords as command-line arguments:

~~~env
ADMIN_EMAIL=felege@info.com
ADMIN_DISPLAY_NAME=Felege
ADMIN_INITIAL_PASSWORD=<strong password>
~~~

Run the bootstrap with the direct migration connection:

~~~powershell
$env:MIGRATION_DATABASE_URL = "<direct owner/migration connection>?sslmode=verify-full"
pnpm auth:bootstrap
~~~

Bootstrap uses a transaction-scoped advisory lock, creates a new super-admin identity, refuses to overwrite an existing credentialed super-admin, and never prints the password. Remove ADMIN_INITIAL_PASSWORD from production after setup.

To change an existing super-admin password, set the same variables and run:

~~~powershell
pnpm auth:reset
~~~

This revokes all existing sessions for that account. Never put these values in NEXT_PUBLIC_* variables or commit environment files.

## Database boundary

- Runtime queries use the restricted app_runtime role, never the owner role.
- Each transaction sets app.user_id; forced RLS policies derive authorization from the active staff row and role.
- Security-definer authentication functions explicitly revoke PUBLIC execution and grant only the runtime role.
- Registration and member edits use Neon transactions, optimistic version checks, and append-only audit entries. Super-admin status changes, custom-option resolution, export, Trash operations, restore, and permanent deletion are checked on the server and again in database functions. Permanent deletion removes associated private Object Storage objects before deleting the Neon rows; backups may retain historical data according to their retention policy.

## Files

Neon Object Storage buckets are private. The server validates real file signatures and final sizes, re-encodes images, and issues short-lived signed upload/download URLs only after authorization.

## Rate limiting and monitoring

Login attempts use email-plus-client-IP and client-IP buckets, each limited to five attempts per 15-minute window. Production must set `TRUSTED_PROXY=true` only when ingress overwrites `X-Real-IP` or `X-Forwarded-For`; otherwise sign-in is deliberately unavailable. State-changing API routes require a same-origin Origin header. Alert on repeated failures, storage-capacity warnings, and database backup failures.

## Backups and recovery

Run daily pg_dump backups with scripts/backup-database.ps1 and separately back up private Object Storage with scripts/backup-storage.ps1. Restore both into a disposable database/branch and storage location, run migrations and permission tests, then reconcile every restored object with member_files before switching traffic.

## Verification status

Run pnpm exec tsc --noEmit --incremental false, pnpm lint, pnpm build, pnpm db:migrate, pnpm test:db, and pnpm test:auth before deployment. The local auth integration test requires a running app and operator-controlled test credentials. Never run mutating integration tests against production.
