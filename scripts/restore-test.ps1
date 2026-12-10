# FitTap restore test (roadmap #9: "a tested restore"). Run from anywhere:
#   powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1
#   powershell -ExecutionPolicy Bypass -File scripts\restore-test.ps1 -Backup "C:\...\FitTap-backups\2026-12-10_2000"
#
# Proves a backup can be brought back, WITHOUT touching the live project:
#   1. starts a throwaway Supabase on this PC (Docker), in a temp folder
#   2. builds the tables from supabase/migrations (the same way a new
#      project would be set up)
#   3. loads the backup's data.sql into it
#   4. compares the row count of every table with the backup
#   5. deletes the throwaway database again
#
# Needs Docker Desktop running. The first run downloads the Supabase images
# (a few GB) and takes a while.

param(
  [string]$Backup,
  [switch]$KeepRunning   # leave the test database up to look around
)

$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..')

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not running. Start it, wait until it says "Engine running", then try again.' }

# The newest backup unless one is given.
if (-not $Backup) {
  $root = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'FitTap-backups'
  $Backup = Get-ChildItem $root -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'data.sql') } |
    Sort-Object Name | Select-Object -Last 1 -ExpandProperty FullName
  if (-not $Backup) { throw "No backup found in $root. Run scripts\backup.ps1 first." }
}
$dataFile = Join-Path $Backup 'data.sql'
if (-not (Test-Path $dataFile)) { throw "No data.sql in $Backup" }
Write-Host "Backup: $Backup"

# What the backup holds: rows per table (COPY blocks end with "\.").
$expected = [ordered]@{}
$table = $null
foreach ($line in [IO.File]::ReadLines($dataFile)) {
  if ($table) {
    if ($line -eq '\.') { $table = $null } else { $expected[$table]++ }
  } elseif ($line -match '^COPY ("?[\w-]+"?\."?[\w-]+"?) ') {
    $table = $Matches[1]
    $expected[$table] = 0
  }
}
if ($expected.Count -eq 0) { throw 'data.sql has no COPY blocks. Make the backup with scripts\backup.ps1 (it uses --use-copy).' }

# A throwaway project folder, so nothing is added to the FitTap repo.
$work = Join-Path $env:TEMP 'fittap-restore-test'
if (Test-Path $work) {
  npx supabase stop --no-backup --workdir $work *> $null
  Remove-Item -Recurse -Force $work
}
New-Item -ItemType Directory -Force $work | Out-Null
Push-Location $work
try {
  npx supabase init | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'supabase init failed' }
  Copy-Item -Recurse (Join-Path $repo 'supabase\migrations') (Join-Path $work 'supabase\migrations')

  Write-Host '-> starting a test database (first time: downloads images)'
  npx supabase start -x realtime,imgproxy,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor --ignore-health-check
  if ($LASTEXITCODE -ne 0) { throw 'Could not start the test database' }

  $db = docker ps --filter 'name=supabase_db_' --format '{{.Names}}' | Where-Object { $_ -like '*restore*' } | Select-Object -First 1
  if (-not $db) { throw 'Test database container not found' }

  # Empty the tables the backup fills (the migrations add a few rows, such
  # as the storage buckets and cron jobs), then load the backup with
  # triggers off, as a restore should.
  $tables = ($expected.Keys -join ', ')
  $load = Join-Path $work 'load.sql'
  @(
    '\set ON_ERROR_STOP on',
    'begin;',
    'set session_replication_role = replica;',
    "truncate $tables cascade;",
    "\i /tmp/data.sql",
    'commit;'
  ) | Set-Content -Encoding ascii $load
  docker cp $dataFile "${db}:/tmp/data.sql" | Out-Null
  docker cp $load "${db}:/tmp/load.sql" | Out-Null
  Write-Host '-> loading the backup'
  docker exec $db psql -q -U supabase_admin -d postgres -f /tmp/load.sql
  if ($LASTEXITCODE -ne 0) { throw 'Loading the backup failed (see the error above)' }

  # Compare row counts. The query goes in a file: Windows PowerShell breaks
  # the double quotes of "schema"."table" when passing them to docker.
  $countFile = Join-Path $work 'count.sql'
  (($expected.Keys | ForEach-Object { "select '$($_ -replace "'", "''")', count(*) from $_" }) -join "`nunion all ") + ';' |
    Set-Content -Encoding ascii $countFile
  docker cp $countFile "${db}:/tmp/count.sql" | Out-Null
  $actual = @{}
  docker exec $db psql -At -F '|' -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -f /tmp/count.sql | ForEach-Object {
    $name, $count = $_ -split '\|'
    $actual[$name] = [int]$count
  }

  $failed = 0
  Write-Host ''
  Write-Host 'Table                                    backup  restored'
  foreach ($name in $expected.Keys) {
    $ok = $actual[$name] -eq $expected[$name]
    if (-not $ok) { $failed++ }
    if (-not $ok -or $expected[$name] -gt 0) {
      Write-Host ('{0,-40} {1,6} {2,9} {3}' -f $name.Replace('"', ''), $expected[$name], $actual[$name], $(if ($ok) { 'ok' } else { 'DIFFERENT' }))
    }
  }
  Write-Host '(tables with no rows in the backup are not listed)'
  Write-Host ''
  if ($failed -eq 0) {
    Write-Host "RESTORE TEST PASSED: all $($expected.Count) tables match the backup." -ForegroundColor Green
  } else {
    Write-Host "RESTORE TEST FAILED: $failed tables differ." -ForegroundColor Red
  }
} finally {
  if (-not $KeepRunning) {
    Write-Host '-> removing the test database'
    npx supabase stop --no-backup --workdir $work *> $null
  } else {
    Write-Host "Test database still running. Stop it with: npx supabase stop --no-backup --workdir `"$work`""
  }
  Pop-Location
}
