@echo off
cd /d "%~dp0"
title Editor georgaigner.net
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js wurde nicht gefunden. Bitte installieren: https://nodejs.org
  pause
  exit /b 1
)
node tools\editor\server.mjs
pause
