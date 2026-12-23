[CmdletBinding(SupportsShouldProcess)]
param()
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
foreach ($file in '.coverage','coverage.xml') {
    $target=Join-Path $root $file
    if ((Test-Path -LiteralPath $target -PathType Leaf) -and $PSCmdlet.ShouldProcess($target,'Remove generated coverage output')) {
        Remove-Item -LiteralPath $target
    }
}
