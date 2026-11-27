$ErrorActionPreference='Stop'
$pgBin=Join-Path $PSScriptRoot '.runtime/postgres/Library/bin'
$pgData=Join-Path $PSScriptRoot '.runtime/pgdata'
$env:PATH="$pgBin;$env:PATH"
& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -m fast -w stop

