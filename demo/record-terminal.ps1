param([int]$Seconds = 20)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

Add-Type -Namespace Holdly -Name Win -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
'@

$term = Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'terminal-run.ps1') -PassThru
Start-Sleep -Seconds 2
$term.Refresh()
if ($term.MainWindowHandle -ne 0) {
  [Holdly.Win]::SetWindowPos($term.MainWindowHandle, [IntPtr]::Zero, 0, 0, 1920, 1040, 0x0040) | Out-Null
}
Start-Sleep -Milliseconds 900

$ffmpeg = Join-Path $repo 'tools\ffmpeg\ffmpeg-9.1-essentials_build\bin\ffmpeg.exe'
& $ffmpeg -hide_banner -loglevel error -y -f gdigrab -framerate 30 -offset_x 0 -offset_y 0 -video_size 1920x1040 -i desktop -t $Seconds -c:v libx264 -preset veryfast -crf 20 'demo\live\clips\08-terminal.mp4'

Stop-Process -Id $term.Id -Force -ErrorAction SilentlyContinue
Write-Output 'terminal recording done'
