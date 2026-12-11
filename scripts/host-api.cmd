@echo off
REM Runs the Holdly API detached from any terminal and restarts it if it exits.
REM Started at logon by scripts/install-autostart.ps1 (no admin required).
setlocal
cd /d "%~dp0.."
set PORT=8443

REM A Fiber channel can be ChannelReady while the peer link is gone, which makes
REM send_payment fail with "max outbound liquidity 0". Reconnect once the nodes
REM have had time to boot, then keep checking.
start "" /b cmd /c "timeout /t 25 /nobreak >nul & node scripts\fiber-spike\connect-peers.mjs >> .testnet-host.peers.log 2>&1"

:loop
"C:\Program Files\nodejs\node.exe" --env-file=.env.render node_modules\tsx\dist\cli.mjs src\server\index.ts >> .testnet-host.api.log 2>> .testnet-host.api.err
echo [%DATE% %TIME%] api exited with %ERRORLEVEL%, restarting in 5s >> .testnet-host.api.err
timeout /t 5 /nobreak >nul
goto loop
