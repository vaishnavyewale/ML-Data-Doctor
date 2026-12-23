$doctorEnv = Join-Path $HOME '.venvs/ml-data-doctor'
$python = Join-Path $doctorEnv 'Scripts/python.exe'
Set-Location (Join-Path $PSScriptRoot '..')
& $python -m alembic upgrade head
exit $LASTEXITCODE
