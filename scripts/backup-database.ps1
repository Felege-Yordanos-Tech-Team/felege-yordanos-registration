param(
  [string]$OutputDirectory = "./backups/database"
)

$ErrorActionPreference = 'Stop'
if (-not $env:BACKUP_DATABASE_URL) { throw 'BACKUP_DATABASE_URL is required and must use a direct Neon connection.' }
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$target = Join-Path $OutputDirectory "gubae-$stamp.dump"
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
pg_dump --format=custom --no-owner --no-privileges --file=$target $env:BACKUP_DATABASE_URL
Write-Output "Database backup written to $target"
