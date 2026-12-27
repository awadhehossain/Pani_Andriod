@echo off
title Pani: building the Android app
cd /d "%~dp0"
if not exist scripts\build-apk.mjs (
  echo Please extract the whole zip first, then double-click build-apk.bat inside the extracted folder.
  echo.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and try again.
) else (
  node scripts\build-apk.mjs
)
echo.
pause
