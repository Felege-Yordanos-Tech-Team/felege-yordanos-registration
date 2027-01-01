# Neon database and file storage

Neon Managed Auth, Neon Postgres, and Neon Object Storage are the application services. Neon Postgres is used through the restricted `app_runtime` role, and Object Storage holds the private photo and membership-form objects.

## Target

- Region: `aws-us-east-2` (Ohio), which supports Neon Object Storage.
- Postgres major: 18. Docker uses `postgres:18`; verify the actual Neon branch with `show server_version_num` before connecting.
- Buckets: private `member-photos` and `member-forms`.
- Application connection: `DATABASE_URL` must use `app_runtime`, never the owner role.
- Migration connection: `MIGRATION_DATABASE_URL` must be a direct owner/migration connection.
- Backup connection: `BACKUP_DATABASE_URL` must be a direct connection suitable for `pg_dump`.

## Auth and first administrator

Managed Auth is configured with email/password enabled and public sign-up disabled. The application still requires an active `staff_profiles` row and an active role, so an Auth account alone grants no access. The app uses the signed-in session for Admin plugin operations; it does not receive a broad Neon API key. MFA is disabled as an accepted temporary risk.

Before the first administrator can sign in, a one-time operator must create the first Managed Auth account, grant its Managed Auth admin capability, and insert the matching active `super_admin` staff/role rows using a restricted bootstrap procedure. Use a project-scoped Console/CLI credential only for that one-time bootstrap, never commit it or configure it in the running app, and revoke/rotate it afterward. Subsequent staff creation and deactivation run through the signed-in `super_admin` session.

Password reset uses Neon Managed Auth email delivery. Configure the production trusted origin, redirect URL, verified sender domain, and custom SMTP provider in Neon Console or with `neon neon-auth config email-provider update`; Neon’s shared provider is for development/testing. Neon does not currently publish a numeric password-reset quota in the relevant documentation, so the app applies its own rate limits and operators must monitor provider errors.

## Local commands

```powershell
docker compose up -d postgres
$env:MIGRATION_DATABASE_URL = "postgresql://neon_owner:local_owner_password@localhost:55432/gubae"
pnpm db:migrate
pnpm db:seed
$env:DATABASE_URL = "postgresql://app_runtime:local_app_password@localhost:55432/gubae"
pnpm test:db
```

`db:migrate` uses an advisory lock and records applied migration versions. It never drops tables. `db:seed` inserts only fake staff IDs and lookup data.

For production Neon, keep `DATABASE_URL` pointed at the restricted `app_runtime` role used by the running app. Run migrations separately with the direct owner/migration connection:

```powershell
$env:MIGRATION_DATABASE_URL = "<production direct owner connection string>"
pnpm db:migrate
```

Do not point local development at a Neon development branch just to test Postgres, and do not use the production owner connection as the app's `DATABASE_URL`. Create the project in the target region, enable Object Storage, deploy `neon.ts`, create a direct migration connection and a separate restricted `app_runtime` role, then run the migration command above. Do not commit environment files or credentials.

## Files

The server validates real bytes, re-encodes images, rejects forms over 1 MB, targets photos near 300 KB, writes metadata in Postgres, and returns five-minute download URLs only after checking the active member/file row. The browser never receives an Object Storage credential.

The usage endpoint reports metadata-based usage to `super_admin` and warns at 80% of the 5 GB Free Object Storage budget. Reconcile this estimate with Neon’s project usage dashboard.

## Backups and restore

Run `scripts/backup-database.ps1` daily with `BACKUP_DATABASE_URL` set to a direct Neon URL. Run `scripts/backup-storage.ps1` on the same schedule with the Neon S3 endpoint and credentials. Keep backups encrypted and access-controlled outside the application workspace.

Restore into a new Neon branch or disposable Docker database with `scripts/restore-database.ps1`, then restore the matching Object Storage snapshot with `scripts/restore-storage.ps1`. Run migrations, permission tests, and a file-to-`member_files` reconciliation before switching traffic. Neon branch restore does not replace the separate Object Storage backup; restore both explicitly.
