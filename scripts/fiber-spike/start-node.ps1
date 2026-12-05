# Start one local Fiber testnet node in the foreground.
# Usage:
#   .\start-node.ps1 -Node buyer
#   .\start-node.ps1 -Node merchant
# Run each in its own terminal. Ctrl+C stops it cleanly.

param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('buyer', 'merchant')]
    [string]$Node
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$envPath = Join-Path $root '.env.local'

if (-not (Test-Path $envPath)) {
    throw "Missing $envPath. Run .\setup-nodes.ps1 first."
}

$prefix = $Node.ToUpperInvariant()
$passwordVar = "${prefix}_FIBER_PASSWORD"
$passwordLine = Get-Content $envPath | Where-Object {
    $_ -match ('^' + [regex]::Escape($passwordVar) + '=')
} | Select-Object -First 1

if (-not $passwordLine) {
    throw "Missing $passwordVar in $envPath."
}

$env:FIBER_SECRET_KEY_PASSWORD = $passwordLine.Substring($passwordVar.Length + 1)
$env:RUST_LOG = 'info'

$nodeDir = Join-Path $root "node-$Node"
$binary = Join-Path $nodeDir 'fnn.exe'
if (-not (Test-Path $binary)) {
    throw "Missing $binary. Run .\setup-nodes.ps1 first."
}

Set-Location $nodeDir
& $binary -c config.yml -d .
