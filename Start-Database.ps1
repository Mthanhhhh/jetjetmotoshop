$ErrorActionPreference='Stop'
$shopRoot=$PSScriptRoot
. (Join-Path $shopRoot 'tools/Project-Common.ps1')
$projectEnvironment = Read-ProjectEnvironment $shopRoot
if ($projectEnvironment['DATABASE_MODE'] -eq 'docker') {
    Push-Location $shopRoot
    try {
        & docker info --format '{{.ServerVersion}}' *> $null
        if ($LASTEXITCODE -ne 0) { throw 'Open Docker Desktop, wait until it is ready, then retry.' }
        & docker compose up -d --wait --wait-timeout 180
        if ($LASTEXITCODE -ne 0) { throw 'Database startup failed. Check docker compose ps and docker compose logs.' }
    } finally { Pop-Location }
    return
}
$pgBin=Join-Path $shopRoot '.runtime/postgres/Library/bin'
$pgData=Join-Path $shopRoot '.runtime/pgdata'
$env:PATH="$pgBin;$env:PATH"
if (-not(Test-Path (Join-Path $pgData 'PG_VERSION'))) { throw 'Database chưa được khởi tạo.' }
& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData status *> $null
if ($LASTEXITCODE -ne 0) {
    & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -l (Join-Path $shopRoot '.runtime/postgres.log') -o '-h 127.0.0.1 -p 5432' -w start
    if ($LASTEXITCODE -ne 0) { throw 'Không khởi động được PostgreSQL; xem .runtime/postgres.log.' }
}
Write-Host 'PostgreSQL sẵn sàng tại 127.0.0.1:5432. MongoDB dùng dịch vụ có sẵn tại 27017.'

