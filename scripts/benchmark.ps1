$python = Join-Path $HOME '.venvs/ml-data-doctor/Scripts/python.exe'
$script = Join-Path $PSScriptRoot '../benchmarks/measure.py'
& $python -B $script @args
exit $LASTEXITCODE
