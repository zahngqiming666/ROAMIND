@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 goto nonode
powershell -NoProfile -Command "try { if ((Invoke-RestMethod 'http://127.0.0.1:43862/health' -TimeoutSec 2).service -eq 'roamind-review') { exit 0 } } catch {}; exit 1"
if errorlevel 1 start "ROAMIND local review" /min node "%~dp0review-server.mjs"
powershell -NoProfile -Command "foreach ($attempt in 1..30) { try { if ((Invoke-RestMethod 'http://127.0.0.1:43862/health' -TimeoutSec 1).service -eq 'roamind-review') { exit 0 } } catch {}; Start-Sleep -Milliseconds 250 }; exit 1"
if errorlevel 1 goto failed
start "" http://127.0.0.1:43862/review/
exit /b 0
:nonode
echo Node.js 22.13 or later is required.
pause
exit /b 1
:failed
echo Port 43862 could not start. Open a terminal here and run node review-server.mjs
pause
exit /b 1
