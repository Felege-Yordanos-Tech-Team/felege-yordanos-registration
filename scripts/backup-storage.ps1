param(
  [string]$OutputDirectory = "./backups/storage"
)

$ErrorActionPreference = 'Stop'
foreach ($name in @('AWS_ENDPOINT_URL_S3', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION')) {
  if (-not [Environment]::GetEnvironmentVariable($name)) { throw "$name is required." }
}
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$target = Join-Path $OutputDirectory $stamp
New-Item -ItemType Directory -Force -Path $target | Out-Null
aws s3 sync "s3://member-photos" (Join-Path $target 'member-photos') --endpoint-url $env:AWS_ENDPOINT_URL_S3 --region $env:AWS_REGION
aws s3 sync "s3://member-forms" (Join-Path $target 'member-forms') --endpoint-url $env:AWS_ENDPOINT_URL_S3 --region $env:AWS_REGION
Write-Output "Object Storage backup written to $target"
