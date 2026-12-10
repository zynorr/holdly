$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path -LiteralPath '.testnet-host.pids')) {
  Write-Host 'The testnet host is not running.'
  exit 0
}

$state = Get-Content -Raw '.testnet-host.pids' | ConvertFrom-Json
foreach ($id in @($state.api, $state.worker)) {
  if ($id) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }
}
Remove-Item '.testnet-host.pids' -ErrorAction SilentlyContinue

Write-Host 'Stopped the API and reconcile worker.'
Write-Host 'Leave Fiber nodes running, or stop them with scripts\fiber-spike\stop-node.ps1.'
