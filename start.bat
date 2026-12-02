@echo off
setlocal
chcp 65001 >nul
title Webshop import szerver
cd /d "%~dp0"

set PORT=8765
set PYTHONIOENCODING=utf-8

rem Python keresése (python vagy a py indító)
set PY=
where python >nul 2>nul && set PY=python
if not defined PY where py >nul 2>nul && set PY=py
if not defined PY (
  echo HIBA: nem talalhato Python. Telepitsd: https://www.python.org/downloads/
  pause
  exit /b 1
)

echo ================================================================
echo  Webshop import - http://localhost:%PORT%
echo  Leallitas: "Leallitas" gomb a feluleten, Ctrl+C, vagy zard be
echo  ezt az ablakot. A port mindharom esetben felszabadul.
echo ================================================================
echo.

%PY% serve.py %PORT% --open
if errorlevel 1 (
  echo.
  pause
)
endlocal
