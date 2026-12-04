@echo off
rem Check and install a new version of Solar Insight (see tools\release.ps1).
rem   release.cmd          = check, compare on real data, install into the Solar-Insight folder
rem   release.cmd /check   = run the checks only
set "ARGS=%*"
if /i "%~1"=="/check" set "ARGS=-CheckOnly"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\release.ps1" %ARGS%
pause
