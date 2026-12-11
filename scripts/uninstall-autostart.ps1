# Removes the Holdly startup shortcuts. Running processes are left alone; stop
# them with scripts/stop-testnet-host.ps1.
$ErrorActionPreference = 'Stop'
$startup = [Environment]::GetFolderPath('Startup')

foreach ($name in @('Holdly API.lnk', 'Holdly Worker.lnk', 'Holdly Fiber Merchant.lnk', 'Holdly Fiber Buyer.lnk')) {
  $path = Join-Path $startup $name
  if (Test-Path $path) {
    Remove-Item -LiteralPath $path -Force
    Write-Host "Removed: $path"
  } else {
    Write-Host "Not present: $path"
  }
}
