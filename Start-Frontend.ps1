$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'tools/Project-Common.ps1')
$projectEnvironment = Read-ProjectEnvironment $PSScriptRoot
$frontendPort = Get-ProjectSetting $projectEnvironment 'FRONTEND_PORT' 5173
Set-Location (Join-Path $PSScriptRoot 'frontend')
npm run dev -- --host 127.0.0.1 --port $frontendPort --strictPort

