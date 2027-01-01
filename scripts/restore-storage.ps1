param(
  [Parameter(Mandatory=$true)][string]$BackupDirectory
)

$ErrorActionPreference = 'Stop'
foreach ($name in @('AWS_ENDPOINT_URL_S3', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION')) {
  if (-not [Environment]::GetEnvironmentVariable($name)) { throw "$name is required." }
}
foreach ($bucket in @('member-photos', 'member-forms')) {
  $source = Join-Path $BackupDirectory $bucket
  if (-not (Test-Path -LiteralPath $source)) { throw "Backup directory not found: $source" }
  aws s3 sync $source "s3://$bucket" --endpoint-url $env:AWS_ENDPOINT_URL_S3 --region $env:AWS_REGION
}
Write-Output "Object Storage restore completed. Reconcile member_files against both buckets."
