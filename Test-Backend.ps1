param([string]$ConfigurationRoot = $PSScriptRoot, [string]$Tests = '')
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'tools/Project-Common.ps1')
$values = Read-ProjectEnvironment $ConfigurationRoot
if ($values['DATABASE_MODE'] -ne 'docker') { throw 'Provide the configuration root of a checkout prepared by Setup-Project.ps1. Tests do not fall back to application databases.' }
if ($Tests -and $Tests -notmatch '^[A-Za-z0-9_,*#]+$') { throw 'Invalid test filter.' }
Push-Location $ConfigurationRoot
try {
    & docker compose exec -T postgres psql -U motoshop -d postgres -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector;'
    if ($LASTEXITCODE -ne 0) { throw 'Start the project database containers first.' }
} finally { Pop-Location }
$settings = @{
    TEST_DB_URL="jdbc:postgresql://127.0.0.1:$($values['POSTGRES_PORT'])/postgres"
    TEST_DB_USERNAME='motoshop'
    TEST_DB_PASSWORD=$values['DB_PASSWORD']
    TEST_MONGODB_URI="mongodb://root:$($values['MONGO_ROOT_PASSWORD'])@127.0.0.1:$($values['MONGO_PORT'])/motoshop_test_base?authSource=admin"
    MAVEN_OPTS='-Xmx768m'
}
$previous = @{}
foreach ($name in $settings.Keys) { $previous[$name]=[Environment]::GetEnvironmentVariable($name,'Process'); [Environment]::SetEnvironmentVariable($name,$settings[$name],'Process') }
Push-Location (Join-Path $PSScriptRoot 'backend')
try {
    $arguments = @('test','-DargLine=-Xmx768m')
    if ($Tests) { $arguments += "-Dtest=$Tests" }
    & .\mvnw.cmd @arguments
    if ($LASTEXITCODE -ne 0) { throw 'Backend tests failed. See backend/target/surefire-reports.' }
} finally {
    Pop-Location
    foreach ($name in $settings.Keys) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
}
