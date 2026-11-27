$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $projectRoot 'data/catalog/images.json') -Raw | ConvertFrom-Json
$assetRoots = @('frontend/public/catalog', 'backend/src/main/resources/static/catalog')
$copied = 0
foreach ($image in $manifest) {
    $relative = $image.localPath -replace '^/catalog/', ''
    $source = Join-Path $projectRoot "data/catalog/images/$relative"
    if (-not (Test-Path -LiteralPath $source -PathType Leaf)) {
        throw "Catalog image is missing: $relative"
    }
    foreach ($assetRoot in $assetRoots) {
        $destination = Join-Path $projectRoot "$assetRoot/$relative"
        New-Item -ItemType Directory -Force -Path (Split-Path $destination -Parent) | Out-Null
        if (-not (Test-Path -LiteralPath $destination)) {
            try { New-Item -ItemType HardLink -Path $destination -Target $source -ErrorAction Stop | Out-Null }
            catch { Copy-Item -LiteralPath $source -Destination $destination }
            $copied++
        }
    }
}
$presentationSource = Join-Path $projectRoot 'frontend/public/catalog-presentation'
$presentationTarget = Join-Path $projectRoot 'backend/src/main/resources/static/catalog-presentation'
New-Item -ItemType Directory -Force -Path $presentationTarget | Out-Null
Get-ChildItem -LiteralPath $presentationSource -File | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $presentationTarget $_.Name)
}
Write-Host "Catalog ready: $($manifest.Count) original images; $copied serving copies restored."
