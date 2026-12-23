$doctorEnv = Join-Path $HOME '.venvs/ml-data-doctor'
$python = Join-Path $doctorEnv 'Scripts/python.exe'
Set-Location (Join-Path $PSScriptRoot '..')
& $python -m pytest -q --cov=ml_data_doctor --cov-fail-under=85
if ($LASTEXITCODE) {exit $LASTEXITCODE}
foreach ($task in 'lint','unit','build','test') {
    npm.cmd --prefix frontend run $task
    if ($LASTEXITCODE) {exit $LASTEXITCODE}
}
