$host.UI.RawUI.WindowTitle = 'Holdly Terminal'
Clear-Host
Write-Host 'Holdly demo - real command output' -ForegroundColor Yellow
Start-Sleep -Seconds 1

Write-Host ''
Write-Host '$ npm test -- --run' -ForegroundColor Cyan
Start-Sleep -Milliseconds 900
Get-Content 'demo/raw/terminal-tests.txt' | Select-Object -Skip 1 | ForEach-Object {
  Write-Host $_ -ForegroundColor Green
  Start-Sleep -Milliseconds 900
}
Start-Sleep -Seconds 2

Write-Host ''
Write-Host '$ curl -s localhost:8443/api/ready' -ForegroundColor Cyan
Start-Sleep -Milliseconds 900
Get-Content 'demo/raw/terminal-ready.txt' | Select-Object -Skip 1 | ForEach-Object {
  Write-Host $_
  Start-Sleep -Milliseconds 550
}
Start-Sleep -Seconds 2

Write-Host ''
Write-Host '$ npm run worker:reconcile' -ForegroundColor Cyan
Start-Sleep -Milliseconds 900
Get-Content 'demo/raw/terminal-worker.txt' | Select-Object -Skip 1 | ForEach-Object {
  Write-Host $_ -ForegroundColor DarkGray
  Start-Sleep -Milliseconds 900
}
Start-Sleep -Seconds 6

