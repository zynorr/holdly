# Registers the Holdly API and reconcile worker to start at logon.
#
# Why: `Start-Process` children die when the launching shell closes, and
# `Register-ScheduledTask`/`schtasks` need administrator rights. Startup-folder
# shortcuts need neither. Each launcher restarts its process if it exits.
#
# Install: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-autostart.ps1
# Remove:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/uninstall-autostart.ps1
param(
  [switch]$SkipStart
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$startup = [Environment]::GetFolderPath('Startup')

$launchers = @(
  @{ Name = 'Holdly API.lnk'; Target = 'cmd.exe'; Arguments = ('/c ""{0}""' -f (Join-Path $repo 'scripts\host-api.cmd')) },
  @{ Name = 'Holdly Worker.lnk'; Target = 'cmd.exe'; Arguments = ('/c ""{0}""' -f (Join-Path $repo 'scripts\host-worker.cmd')) },
  @{ Name = 'Holdly Fiber Merchant.lnk'; Target = 'powershell.exe'; Arguments = ('-NoProfile -ExecutionPolicy Bypass -File "{0}" -Node merchant' -f (Join-Path $repo 'scripts\fiber-spike\run-node.ps1')) },
  @{ Name = 'Holdly Fiber Buyer.lnk'; Target = 'powershell.exe'; Arguments = ('-NoProfile -ExecutionPolicy Bypass -File "{0}" -Node buyer' -f (Join-Path $repo 'scripts\fiber-spike\run-node.ps1')) }
)

foreach ($entry in $launchers) {
  $target = if ($entry.Target -eq 'powershell.exe') { 'powershell.exe' } else { 'cmd.exe' }
  if (-not $target) { throw "Bad launcher: $($entry.Name)" }
}
if (-not (Test-Path (Join-Path $repo '.env.render'))) {
  throw 'Missing .env.render. Run: npm run render:env'
}
if (-not (Test-Path (Join-Path $repo 'scripts\fiber-spike\.env.local'))) {
  throw 'Missing scripts/fiber-spike/.env.local. Run scripts/fiber-spike/setup-nodes.ps1 first.'
}

$shell = New-Object -ComObject WScript.Shell
foreach ($entry in $launchers) {
  $shortcutPath = Join-Path $startup $entry.Name
  $shortcut = $shell.CreateShortcut($shortcutPath)
  $shortcut.TargetPath = $entry.Target
  $shortcut.Arguments = $entry.Arguments
  $shortcut.WorkingDirectory = $repo
  $shortcut.WindowStyle = 7            # minimized
  $shortcut.Description = 'Holdly testnet host'
  $shortcut.Save()
  Write-Host "Installed startup shortcut: $shortcutPath"
}

if (-not $SkipStart) {
  # WMI-owned processes survive this shell exiting, unlike Start-Process children.
  foreach ($entry in $launchers) {
    $commandLine = '{0} {1}' -f $entry.Target, $entry.Arguments
    Invoke-CimMethod -ClassName Win32_Process -MethodName Create `
      -Arguments @{ CommandLine = $commandLine; CurrentDirectory = $repo } | Out-Null
    Write-Host "Started: $($entry.Name)"
  }
}

Write-Host ''
Write-Host 'Check:'
Write-Host '  Get-CimInstance Win32_Process -Filter "Name = ''node.exe''" | Select-Object ProcessId'
Write-Host '  curl.exe -fsS https://<machine>.<tailnet>.ts.net/api/ready'
Write-Host ''
Write-Host 'These start at logon. Enable automatic sign-in (netplwiz) so a reboot'
Write-Host 'restores the demo without a human at the keyboard.'
