$ErrorActionPreference = 'Stop'
function Read-ProjectEnvironment([string]$Root) {
    $values = @{}
    $path = Join-Path $Root '.env'
    if (Test-Path -LiteralPath $path) {
        foreach ($line in Get-Content -LiteralPath $path) {
            if ($line -match '^\s*([A-Z][A-Z0-9_]*)=(.*)$') { $values[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'") }
        }
    }
    return $values
}
function Get-ProjectSetting($Values, [string]$Name, $Default) {
    if ($Values.ContainsKey($Name) -and $Values[$Name] -ne '') { return $Values[$Name] }
    return $Default
}
function Assert-ProjectTools {
    foreach ($name in @('java', 'node', 'npm', 'docker')) {
        if (-not (Get-Command $name -ErrorAction SilentlyContinue)) { throw "Missing $name. Install JDK 21+, Node.js 22+ and Docker Desktop first." }
    }
    $javaInfo = (& java --version | Out-String)
    if ($javaInfo -notmatch '(?:openjdk|java)\s+(\d+)' -or [int]$Matches[1] -lt 21) { throw 'JDK 21 or newer is required.' }
    $nodeVersion = & node --version
    if ($nodeVersion -notmatch '^v\d+\.\d+\.\d+' -or [version]($nodeVersion.Trim().TrimStart('v')) -lt [version]'22.13.0') { throw 'Node.js 22.13 or newer is required.' }
    & docker compose version *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose is required.' }
    & docker info --format '{{.ServerVersion}}' *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Open Docker Desktop with Linux containers, wait until it is ready, then retry.' }
}
function New-ProjectSecret([int]$Bytes = 24) {
    $buffer = New-Object byte[] $Bytes
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($buffer) } finally { $generator.Dispose() }
    return ([BitConverter]::ToString($buffer)).Replace('-', '').ToLowerInvariant()
}
function Write-ProjectUtf8([string]$Path, [string]$Text) {
    [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding($false)))
}
function Get-ProjectFileHash([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    $hasher = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($hasher.ComputeHash($stream))).Replace('-', '') }
    finally { $hasher.Dispose(); $stream.Dispose() }
}
