# Build an isolated static project. Never copy the checkout or load local .env files.
[CmdletBinding()]
param(
    [string]$Output = (Join-Path $env:TEMP ("doctor-vercel-" + [guid]::NewGuid())),
    [switch]$Verify
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$python = Join-Path $HOME '.venvs\ml-data-doctor\Scripts\python.exe'
if (Test-Path -LiteralPath $Output) { throw "Choose an unused output directory." }
$bundle = (New-Item -ItemType Directory -Path $Output).FullName
$public = Join-Path $bundle 'public'
$oldPath = $env:PYTHONPATH
Push-Location (Join-Path $root 'frontend')
try {
    & .\node_modules\.bin\vite.cmd build demo --outDir $public
    if ($LASTEXITCODE) { throw 'Static frontend build failed.' }
    $env:PYTHONPATH = Join-Path $root 'src'
    & $python -B (Join-Path $PSScriptRoot 'demo_data.py') $public
    if ($LASTEXITCODE) { throw 'Synthetic report generation failed.' }
    Copy-Item -LiteralPath .\demo\vercel.json -Destination $bundle
    if ($Verify) {
        & node .\demo\check.mjs $public
        if ($LASTEXITCODE) { throw 'Demo verification failed.' }
    }
    Write-Output "Vercel project folder $bundle"
    Write-Output "Static site $public"
} finally {
    $env:PYTHONPATH = $oldPath
    Pop-Location
}
