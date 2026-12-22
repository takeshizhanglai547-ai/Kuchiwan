@echo off
rem BASOU - Run. All work is done in tools\basou.ps1 (this file is ASCII only on purpose).
chcp 65001 >nul
cd /d "%~dp0"
if not exist "tools\basou.ps1" (
  echo tools\basou.ps1 not found. Please run this file inside the ue5 folder.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\basou.ps1" -Mode Run
set "RC=%ERRORLEVEL%"
echo.
if not "%RC%"=="0" pause
exit /b %RC%
