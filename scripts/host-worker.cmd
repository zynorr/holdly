@echo off
REM Runs the reconcile worker detached from any terminal and restarts it if it
REM exits. Started at logon by scripts/install-autostart.ps1 (no admin required).
setlocal
cd /d "%~dp0.."
set RECONCILE_INTERVAL_MS=15000

:loop
"C:\Program Files\nodejs\node.exe" --env-file=.env.render node_modules\tsx\dist\cli.mjs src\server\workers\reconcileWorkerMain.ts >> .testnet-host.worker.log 2>> .testnet-host.worker.err
echo [%DATE% %TIME%] worker exited with %ERRORLEVEL%, restarting in 5s >> .testnet-host.worker.err
timeout /t 5 /nobreak >nul
goto loop
