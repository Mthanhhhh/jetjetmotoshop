$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'tools/Project-Common.ps1')
$projectEnvironment = Read-ProjectEnvironment $PSScriptRoot
$backendPort = Get-ProjectSetting $projectEnvironment 'SERVER_PORT' 8080
$connection=Get-NetTCPConnection -LocalPort $backendPort -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($connection) {
    $backendProcess=Get-CimInstance Win32_Process -Filter ("ProcessId="+$connection.OwningProcess)
    $projectPath=[IO.Path]::GetFullPath($PSScriptRoot)
    $belongsToProject=$backendProcess.CommandLine.IndexOf($projectPath,[StringComparison]::OrdinalIgnoreCase) -ge 0
    if (-not $belongsToProject -and $backendProcess.CommandLine -match '@([^" ]+\.argfile)') {
        $argumentFile=$Matches[1]
        if (Test-Path -LiteralPath $argumentFile) {
            $arguments=(Get-Content -LiteralPath $argumentFile -Raw).Replace('\\','\')
            $belongsToProject=$arguments.IndexOf($projectPath,[StringComparison]::OrdinalIgnoreCase) -ge 0
        }
    }
    if ($backendProcess.Name -eq 'java.exe' -and $belongsToProject -and $backendProcess.CommandLine.Contains('vn.motoshop.MotoShopApplication')) {
        Stop-Process -Id $connection.OwningProcess
        Write-Host 'Đã dừng backend của dự án. Có thể bấm Run MotoShop local trong IntelliJ.'
    } else { throw "Cổng $backendPort thuộc chương trình khác; không dừng chương trình đó." }
} else { Write-Host 'Backend chưa chạy; có thể bấm Run trong IntelliJ.' }

