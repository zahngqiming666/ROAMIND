@echo off
setlocal
where pwsh.exe >nul 2>nul
if errorlevel 1 (
  powershell.exe -NoLogo -NoProfile -File "%~dpn0.ps1" %*
) else (
  pwsh.exe -NoLogo -NoProfile -File "%~dpn0.ps1" %*
)
if errorlevel 1 (
  pause
  exit /b 1
)
if "%~1"=="" start "" "http://127.0.0.1:4317/"
