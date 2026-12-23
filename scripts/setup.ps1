$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if (Test-Path .env) { throw 'Existing .env preserved. Use your existing secrets.' }
function New-DoctorSecret {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-','')
}
$content = (Get-Content .env.example -Raw).Replace('DB_PASSWORD=', 'DB_PASSWORD=' + (New-DoctorSecret)).Replace('DASHBOARD_PASSWORD=', 'DASHBOARD_PASSWORD=' + (New-DoctorSecret))
New-Item -ItemType File -Path .env -Value $content | Out-Null
Write-Output 'Created local .env. Keep it private.'
