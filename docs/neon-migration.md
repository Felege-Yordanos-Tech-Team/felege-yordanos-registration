# Neon database and file storage

Neon Postgres and Neon Object Storage are the production services. Authentication is implemented in the application database with local PostgreSQL staff credentials and sessions.

## Target

- Region: aws-us-east-2 (Ohio), which supports Neon Object Storage.
- Postgres major: 18. Docker uses postgres:18; verify the actual Neon branch with show server_version_num before connecting.
- Buckets: private member-photos and member-forms.
- Application connection: DATABASE_URL must use app_runtime, never the owner role.
- Migration connection: MIGRATION_DATABASE_URL must be a direct owner/migration connection.
- Backup connection: BACKUP_DATABASE_URL must be a direct connection suitable for pg_dump.

## Local authentication and first administrator

Local authentication stores normalized staff emails, salted scrypt hashes, and revocable session hashes in public.auth_credentials and public.auth_sessions. The application still requires an active staff_profiles row and active roles.

Set these server-only values in `.env.local` for local setup, or in the operator's secure environment for production. Do not pass passwords as command-line arguments:

~~~env
ADMIN_EMAIL=felege@info.com
ADMIN_DISPLAY_NAME=Felege
ADMIN_INITIAL_PASSWORD=<strong password>
~~~

Then run:

~~~powershell
$env:MIGRATION_DATABASE_URL = "<direct owner/migration connection>?sslmode=verify-full"
pnpm auth:bootstrap
~~~

The command is one-time, advisory-lock protected, and creates a new super-admin identity. Remove ADMIN_INITIAL_PASSWORD after setup. To reset an existing super-admin, set the same variables and run pnpm auth:reset; this revokes active sessions.

## Local commands

~~~powershell
docker compose up -d postgres
$env:MIGRATION_DATABASE_URL = "postgresql://neon_owner:local_owner_password@localhost:55432/gubae"
pnpm db:migrate
$env:DATABASE_URL = "postgresql://app_runtime:local_app_password@localhost:55432/gubae"
pnpm auth:bootstrap
pnpm run dev
~~~

db:migrate uses an advisory lock and records applied migration versions. It never drops tables. Bootstrap creates a real staff identity; there is no fake-data seed command.

Member records, admin changes, soft deletion, Trash restore/permanent deletion, and reviewed custom options are stored in Neon and accessed through authenticated backend APIs. Browser storage is not used for member data or registration drafts. Draft progress and selected files are lost on refresh before submission. Permanent deletion removes associated private Object Storage objects before the member rows are deleted; backups may retain historical data according to their retention policy.

For production Neon, keep DATABASE_URL pointed at the restricted app_runtime role used by the running app. Run migrations separately:

~~~powershell
$env:MIGRATION_DATABASE_URL = "<production direct owner connection string>?sslmode=verify-full"
pnpm db:migrate
~~~

Do not point local development at a Neon branch just to test Postgres, and do not use the production owner connection as the app DATABASE_URL. Do not commit environment files or credentials.

## Files

The server validates real bytes, re-encodes images, rejects forms over 1 MB, targets photos near 300 KB, writes metadata in Postgres, and returns short-lived download URLs only after checking the active member/file row. The browser never receives an Object Storage credential.

## Backups and restore

Run scripts/backup-database.ps1 daily with BACKUP_DATABASE_URL set to a direct Neon URL. Run scripts/backup-storage.ps1 on the same schedule with the Neon S3 endpoint and credentials. Keep backups encrypted and access-controlled outside the application workspace.

Restore into a new Neon branch or disposable Docker database with scripts/restore-database.ps1, then restore the matching Object Storage snapshot with scripts/restore-storage.ps1. Run migrations, permission tests, and a file-to-member_files reconciliation before switching traffic.
