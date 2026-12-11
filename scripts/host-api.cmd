@echo off
REM Runs the Holdly API detached from any terminal and restarts it if it exits.
REM Started at logon by scripts/install-autostart.ps1 (no admin required).
setlocal
cd /d "%~dp0.."
set PORT=8443

:loop
"C:\Program Files\nodejs\node.exe" --env-file=.env.render node_modules\tsx\dist\cli.mjs src\server\index.ts >> .testnet-host.api.log 2>> .testnet-host.api.err
echo [%DATE% %TIME%] api exited with %ERRORLEVEL%, restarting in 5s >> .testnet-host.api.err
timeout /t 5 /nobreak >nul
goto loop
