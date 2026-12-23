$doctorEnv = Join-Path $HOME '.venvs/ml-data-doctor'
$python = Join-Path $doctorEnv 'Scripts/python.exe'
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
if (!(Test-Path -LiteralPath $doctorEnv)) {
    py -3.13 -m venv $doctorEnv
    if ($LASTEXITCODE) {throw 'Could not create environment'}
}
if (!(Test-Path -LiteralPath $python)) {throw 'Existing directory preserved. Check the interpreter path.'}
& $python -m pip install -r requirements-dev.lock
if ($LASTEXITCODE) {throw 'Dependency installation failed'}
npm.cmd --prefix frontend install --no-audit --no-fund
if ($LASTEXITCODE) {throw 'npm ci failed'}
npm.cmd --prefix frontend run build
if ($LASTEXITCODE) {throw 'Build failed'}
& $python -m uvicorn ml_data_doctor.api:app --app-dir src --no-access-log
