# Start the local stack. Never replace existing configuration.
[CmdletBinding()]
param([switch]$Monitoring, [switch]$NoBuild)
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
    if (-not (Test-Path -LiteralPath .env)) { & .\scripts\setup.ps1 }
    $options = @()
    if ($Monitoring) { $options += '--profile', 'monitoring' }
    $build = if ($NoBuild) { '--no-build' } else { '--build' }
    docker compose @options up -d $build --wait --wait-timeout 240
    if ($LASTEXITCODE) { throw 'Startup failed. Check docker compose ps -a and the failing service logs.' }
    $binding = docker compose port app 8000
    if ($LASTEXITCODE) { throw 'Cannot determine the application port.' }
    Write-Output "ML Data Doctor is available at http://$binding"
    if ($Monitoring) {
        $dashboard = docker compose port grafana 3000
        if ($LASTEXITCODE) { throw 'Cannot determine the Grafana port.' }
        Write-Output "Grafana is available at http://$dashboard"
    }
} finally { Pop-Location }
