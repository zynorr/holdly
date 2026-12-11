@echo off
REM Runs the reconcile worker detached from any terminal and restarts it if it
REM exits. Started at logon by scripts/install-autostart.ps1 (no admin required).
setlocal
cd /d "%~dp0.."
set RECONCILE_INTERVAL_MS=15000

REM Keep the Fiber peer link healthy: a ready channel with no peer connection
REM cannot route payments. Cheap and idempotent when already connected.
start "" /b cmd /c ":peers & timeout /t 120 /nobreak >nul & node scripts\fiber-spike\connect-peers.mjs >> .testnet-host.peers.log 2>&1 & goto peers"

:loop
"C:\Program Files\nodejs\node.exe" --env-file=.env.render node_modules\tsx\dist\cli.mjs src\server\workers\reconcileWorkerMain.ts >> .testnet-host.worker.log 2>> .testnet-host.worker.err
echo [%DATE% %TIME%] worker exited with %ERRORLEVEL%, restarting in 5s >> .testnet-host.worker.err
timeout /t 5 /nobreak >nul
goto loop
