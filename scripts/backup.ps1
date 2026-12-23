# FitTap backup (roadmap #9). Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File scripts\backup.ps1
#
# Saves the live database and its pictures into
#   Documents\FitTap-backups\<date>\
#     roles.sql     database roles
#     schema.sql    tables, functions, rules
#     data.sql      all rows (members, payments, check-ins, sign-ins...)
#     storage\      member photos, payment QR codes, card designs
#
# Needs: Docker Desktop running, and the project linked once with
# `npx supabase link`. The backup holds personal data: keep the folder
# private and OUTSIDE the project folder. Never commit it.

param(
  [string]$Destination = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'FitTap-backups')
)

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

function Invoke-Step([string]$label, [scriptblock]$command) {
  Write-Host "-> $label"
  & $command
  if ($LASTEXITCODE -ne 0) { throw "Failed: $label" }
}

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not running. Start it, wait until it says "Engine running", then try again.' }

$folder = Join-Path $Destination (Get-Date -Format 'yyyy-MM-dd_HHmm')
New-Item -ItemType Directory -Force $folder | Out-Null

Invoke-Step 'roles'  { npx supabase db dump --remote --role-only -f (Join-Path $folder 'roles.sql') }
Invoke-Step 'schema' { npx supabase db dump --remote -f (Join-Path $folder 'schema.sql') }
Invoke-Step 'data'   { npx supabase db dump --remote --data-only --use-copy -f (Join-Path $folder 'data.sql') }

# Pictures are not in the database dump. A bucket that is still empty is fine.
# The copy needs a relative destination (it misreads "C:\..." paths), so it
# runs inside the backup folder; each bucket lands in storage\<bucket>.
$repo = (Get-Location).Path
New-Item -ItemType Directory -Force (Join-Path $folder 'storage') | Out-Null
Push-Location $folder
try {
  foreach ($bucket in 'member-photos', 'payment-qr', 'card-designs', 'payment-proofs', 'support-attachments', 'member-payment-proofs') {
    Write-Host "-> pictures: $bucket"
    npx --prefix $repo supabase storage cp -r --remote --experimental --workdir $repo "ss:///$bucket" 'storage' | Out-Null
    if ($LASTEXITCODE -ne 0) { Write-Warning "Could not copy $bucket (empty, or no access). The database backup is still complete." }
  }
} finally {
  Pop-Location
}

$size = (Get-ChildItem $folder -Recurse -File | Measure-Object Length -Sum).Sum
Write-Host ""
Write-Host ("Backup saved: {0} ({1:N0} KB)" -f $folder, ($size / 1KB))
Write-Host 'Test it now and then with: scripts\restore-test.ps1'
