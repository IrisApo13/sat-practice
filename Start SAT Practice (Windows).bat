@echo off
rem Double-click this file (Windows) to start SAT Practice.
rem The first time, it downloads the question bank, which takes a few minutes.
cd /d "%~dp0"
title SAT Practice

set PY=
where py >nul 2>nul && set PY=py -3
if not defined PY where python >nul 2>nul && set PY=python
if not defined PY (
  echo.
  echo   Python isn't installed yet. Install it from https://www.python.org/downloads/
  echo   and tick "Add python.exe to PATH" on the first screen of the installer.
  echo   Then double-click this file again.
  echo.
  pause
  exit /b 1
)

if not exist sat.db (
  echo.
  echo   Downloading the question bank from College Board.
  echo   This only happens the first time and takes a few minutes.
  echo.
)
%PY% scrape.py --if-needed
if errorlevel 1 (
  echo.
  echo   The download stopped early. Check your internet connection and
  echo   double-click this file again. It picks up where it left off.
  pause
  exit /b 1
)

echo.
echo   Starting SAT Practice. Your browser will open in a moment.
echo   KEEP THIS WINDOW OPEN while you practice. Closing it stops the app.
echo.
%PY% server.py
pause
