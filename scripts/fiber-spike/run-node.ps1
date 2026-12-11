# Runs one Fiber testnet node detached, restarting it if it exits.
#
# Used by scripts/install-autostart.ps1 so the nodes survive the shell that
# started them and come back after a reboot.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/fiber-spike/run-node.ps1 -Node merchant
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('buyer', 'merchant')]
  [string]$Node
)

$root = $PSScriptRoot
$envPath = Join-Path $root '.env.local'
if (-not (Test-Path $envPath)) { throw "Missing $envPath. Run ./setup-nodes.ps1 first." }

$prefix = $Node.ToUpperInvariant()
$passwordVar = "${prefix}_FIBER_PASSWORD"
$line = Get-Content $envPath | Where-Object { $_ -match ('^' + [regex]::Escape($passwordVar) + '=') } | Select-Object -First 1
if (-not $line) { throw "Missing $passwordVar in $envPath." }

$env:FIBER_SECRET_KEY_PASSWORD = $line.Substring($passwordVar.Length + 1)
$env:RUST_LOG = 'info'

$nodeDir = Join-Path $root "node-$Node"
$binary = Join-Path $nodeDir 'fnn.exe'
if (-not (Test-Path $binary)) { throw "Missing $binary. Run ./setup-nodes.ps1 first." }

$log = Join-Path $root "logs\node-$Node.log"
New-Item -ItemType Directory -Force -Path (Join-Path $root 'logs') | Out-Null

Set-Location $nodeDir
while ($true) {
  $stamp = (Get-Date).ToString('o')
  Add-Content -LiteralPath $log -Value "$stamp starting $Node"
  & $binary -c config.yml -d . *>> $log
  Add-Content -LiteralPath $log -Value ("{0} {1} exited with {2}; restarting in 5s" -f (Get-Date).ToString('o'), $Node, $LASTEXITCODE)
  Start-Sleep -Seconds 5
}
