@echo off
chcp 65001 >nul
set "MODE=-Install"
if /i "%~1"=="/remove" set "MODE=-Uninstall"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0deye-sync.ps1" %MODE%
pause
