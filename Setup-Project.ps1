param(
    [ValidateRange(1024,65535)][int]$PostgresPort = 5433,
    [ValidateRange(1024,65535)][int]$MongoPort = 27018,
    [ValidateRange(1024,65535)][int]$BackendPort = 8080,
    [ValidateRange(1024,65535)][int]$FrontendPort = 5173,
    [switch]$CheckOnly,
    [switch]$RefreshDependencies
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
. (Join-Path $root 'tools/Project-Common.ps1')
Assert-ProjectTools
if ($CheckOnly) { Write-Host 'Java, Node.js, Docker and Compose are ready.'; return }
$environmentFile = Join-Path $root '.env'
$existing = Read-ProjectEnvironment $root
if ((Test-Path -LiteralPath $environmentFile) -and $existing['DATABASE_MODE'] -ne 'docker') {
    throw 'Existing configuration was preserved. Run setup in a separate fresh checkout; this script does not convert or replace an existing database.'
}
if (Test-Path -LiteralPath $environmentFile) {
    foreach ($key in @('DB_PASSWORD','MONGO_ROOT_PASSWORD','MONGO_APP_PASSWORD','JWT_SECRET')) {
        if (-not $existing[$key] -or $existing[$key].StartsWith('REPLACE_')) {
            throw 'Existing .env is incomplete or still contains template values. It was preserved; use Setup on a fresh checkout or finish the configuration yourself.'
        }
    }
}
$runtime = Join-Path $root '.runtime'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
if (-not (Test-Path -LiteralPath $environmentFile)) {
    if (@($PostgresPort,$MongoPort,$BackendPort,$FrontendPort | Select-Object -Unique).Count -ne 4) { throw 'All four ports must be different.' }
    foreach ($port in @($PostgresPort,$MongoPort,$BackendPort,$FrontendPort)) {
        $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        if ($listener) { throw "Port $port is occupied. Pass another port to Setup-Project.ps1." }
    }
    $dbPassword = New-ProjectSecret
    $mongoRoot = New-ProjectSecret
    $mongoPassword = New-ProjectSecret
    $adminPassword = New-ProjectSecret 12
    $customerPassword = New-ProjectSecret 12
    $jwtSecret = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((New-ProjectSecret 32)))
    $hasher = [Security.Cryptography.SHA256]::Create()
    try { $workspaceHash = ([BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes($root.ToLowerInvariant())))).Replace('-', '').Substring(0,10).ToLowerInvariant() } finally { $hasher.Dispose() }
    $content = @"
DATABASE_MODE=docker
COMPOSE_PROJECT_NAME=motoshop-$workspaceHash
POSTGRES_PORT=$PostgresPort
MONGO_PORT=$MongoPort
SERVER_PORT=$BackendPort
FRONTEND_PORT=$FrontendPort
SPRING_PROFILES_ACTIVE=local,starter
DB_URL=jdbc:postgresql://127.0.0.1:$PostgresPort/motoshop
DB_USERNAME=motoshop
DB_PASSWORD=$dbPassword
MONGO_ROOT_PASSWORD=$mongoRoot
MONGO_APP_PASSWORD=$mongoPassword
MONGODB_URI=mongodb://motoshop:$mongoPassword@127.0.0.1:$MongoPort/motoshop?authSource=motoshop
JWT_SECRET=$jwtSecret
STARTER_SEED=true
STARTER_ADMIN_PASSWORD=$adminPassword
STARTER_CUSTOMER_PASSWORD=$customerPassword
PUBLIC_MEDIA_MAP=../data/starter/media-urls.json
CHAT_PROVIDER=none
LOCAL_EMBEDDING_PROVIDER=none
LOCAL_VECTOR_ENABLED=false
VECTOR_ENABLED=false
EMBEDDING_PROVIDER=none
SEED_DEMO_USERS=false
SEED_DEMO_TRACKING=false
COOKIE_SECURE=false
CORS_ORIGINS=http://localhost:$FrontendPort,http://127.0.0.1:$FrontendPort
APP_PUBLIC_URL=http://127.0.0.1:$FrontendPort
GEMINI_API_KEY=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
CLOUDINARY_FOLDER=jetjetmotoshop
"@
    Write-ProjectUtf8 $environmentFile $content
    $credentials = @{ sellerUsername='seller';sellerPassword=$adminPassword;customerUsername='customer';customerPassword=$customerPassword;databaseUsername='motoshop';databasePassword=$dbPassword }
    Write-ProjectUtf8 (Join-Path $runtime 'credentials.json') ($credentials | ConvertTo-Json)
    Write-ProjectUtf8 (Join-Path $runtime 'TAI-KHOAN-LOCAL.txt') "ADMIN: seller`nPassword: $adminPassword`nCUSTOMER: customer`nPassword: $customerPassword`nThese accounts belong only to this local checkout."
    $postman = @{name='MotoShop private local';values=@(@{key='baseUrl';value="http://127.0.0.1:$BackendPort/api";enabled=$true},@{key='adminUsername';value='seller';enabled=$true},@{key='adminPassword';value=$adminPassword;enabled=$true;type='secret'})}
    Write-ProjectUtf8 (Join-Path $runtime 'postman.local.environment.json') ($postman | ConvertTo-Json -Depth 6)
}
$values = Read-ProjectEnvironment $root
$apiPort = Get-ProjectSetting $values 'SERVER_PORT' 8080
Write-ProjectUtf8 (Join-Path $root 'frontend/.env.local') "API_PROXY_TARGET=http://127.0.0.1:$apiPort`n"
& (Join-Path $root 'Start-Database.ps1')
$dependencyHash = Get-ProjectFileHash (Join-Path $root 'frontend/package-lock.json')
$dependencyStamp = Join-Path $runtime 'frontend-dependencies.sha256'
$dependenciesReady = (Test-Path -LiteralPath (Join-Path $root 'frontend/node_modules/.package-lock.json')) -and (Test-Path -LiteralPath $dependencyStamp)
if ($dependenciesReady) { $dependenciesReady = (Get-Content -LiteralPath $dependencyStamp -Raw).Trim() -eq $dependencyHash }
if ($RefreshDependencies -or -not $dependenciesReady) {
    Push-Location (Join-Path $root 'frontend')
    try {
        & npm ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Frontend dependency installation failed.' }
        Write-ProjectUtf8 $dependencyStamp $dependencyHash
    } finally { Pop-Location }
} else { Write-Host 'Frontend dependencies already match package-lock.json.' }
Write-Host 'Setup completed. Run .\Start-Backend.ps1, then .\Start-Frontend.ps1 in another terminal.'
Write-Host 'The first backend startup creates SQL tables and seeds both databases. Wait for Started/Readiness ready.'
Write-Host 'Local account passwords: .runtime/TAI-KHOAN-LOCAL.txt. Never publish this file or .env.'
