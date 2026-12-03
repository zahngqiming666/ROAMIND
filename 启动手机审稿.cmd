@echo off
setlocal
cd /d "%~dp0"
set "REVIEW_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%REVIEW_NODE%" set "REVIEW_NODE=node"
"%REVIEW_NODE%" scripts\start-mobile-review.mjs --open %*
if errorlevel 1 (
  pause
  exit /b 1
)
