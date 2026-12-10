[CmdletBinding()]
param(
  [string]$EnvFile = '.env.render',
  [int]$Port = 8443
)

# Serves the Holdly API and reconcile worker on the same machine as the Fiber
# nodes, so FIBER_RPC_URL can stay on 127.0.0.1. Expose the API with
# `tailscale funnel $Port on` and point Cloudflare Pages API_ORIGIN at the
# resulting HTTPS URL.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not (Test-Path -LiteralPath $EnvFile)) {
  throw "Missing $EnvFile. Run: npm run render:env"
}
if (Test-Path -LiteralPath '.testnet-host.pids') {
  throw 'Already running. Stop it with: npm run testnet:host:stop'
}

function Import-EnvFile([string]$path) {
  foreach ($line in Get-Content -LiteralPath $path) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $separator = $trimmed.IndexOf('=')
    if ($separator -le 0) { continue }
    $name = $trimmed.Substring(0, $separator).Trim()
    $value = $trimmed.Substring($separator + 1).Trim()
    if ($value.Length -ge 2 -and (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'")))) {
      $value = $value.Substring(1, $value.Length - 2)
    }
    Set-Item -Path "Env:$name" -Value $value
  }
}

Import-EnvFile $EnvFile
$env:PORT = "$Port"

Remove-Item '.testnet-host.api.log', '.testnet-host.api.err', '.testnet-host.worker.log', '.testnet-host.worker.err' -ErrorAction SilentlyContinue

$api = Start-Process -FilePath 'node.exe' `
  -ArgumentList 'node_modules/tsx/dist/cli.mjs', 'src/server/index.ts' `
  -NoNewWindow -RedirectStandardOutput '.testnet-host.api.log' -RedirectStandardError '.testnet-host.api.err' -PassThru

$worker = Start-Process -FilePath 'node.exe' `
  -ArgumentList 'node_modules/tsx/dist/cli.mjs', 'src/server/workers/reconcileWorkerMain.ts' `
  -NoNewWindow -RedirectStandardOutput '.testnet-host.worker.log' -RedirectStandardError '.testnet-host.worker.err' -PassThru

@{ api = $api.Id; worker = $worker.Id; port = $Port; startedAt = (Get-Date).ToString('o') } |
  ConvertTo-Json | Set-Content -LiteralPath '.testnet-host.pids'

Write-Host "API     http://127.0.0.1:$Port  (pid $($api.Id))"
Write-Host "Worker  pid $($worker.Id)"
Write-Host 'Logs    .testnet-host.api.log / .testnet-host.worker.log'
Write-Host ''
Write-Host 'Next:'
Write-Host "  tailscale funnel --bg --yes $Port   # serves on public port 443"
Write-Host '  tailscale funnel status             # prints the stable URL'
Write-Host '  Cloudflare Pages API_ORIGIN=https://<machine>.<tailnet>.ts.net'
