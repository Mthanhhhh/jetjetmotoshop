$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'tools/Project-Common.ps1')
$projectEnvironment = Read-ProjectEnvironment $PSScriptRoot
if ($projectEnvironment['DATABASE_MODE'] -eq 'docker') {
    Push-Location $PSScriptRoot
    try {
        & docker compose down
        if ($LASTEXITCODE -ne 0) { throw 'Could not stop project database containers.' }
    } finally { Pop-Location }
    return
}
$pgBin=Join-Path $PSScriptRoot '.runtime/postgres/Library/bin'
$pgData=Join-Path $PSScriptRoot '.runtime/pgdata'
$env:PATH="$pgBin;$env:PATH"
& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -m fast -w stop

