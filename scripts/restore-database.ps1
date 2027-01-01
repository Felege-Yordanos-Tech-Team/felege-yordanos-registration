param(
  [Parameter(Mandatory=$true)][string]$BackupFile,
  [Parameter(Mandatory=$true)][string]$TargetDatabaseUrl
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $BackupFile)) { throw "Backup file not found: $BackupFile" }
pg_restore --clean --if-exists --no-owner --no-privileges --dbname=$TargetDatabaseUrl $BackupFile
Write-Output "Database restore completed. Run npm/pnpm db:migrate and verify RLS tests before use."
