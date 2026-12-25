@echo off
title Enganxa
set PYTHONUTF8=1
chcp 65001 >nul
set "PY=%~dp0.venv\Scripts\python.exe"
rem Para usar otro Python, escribe su ruta en python.txt
if exist "%~dp0python.txt" set /p PY=<"%~dp0python.txt"
if not exist "%PY%" (
  echo Falta instalar Enganxa. Haz doble clic en "Instalar.cmd" y vuelve a abrir este archivo.
  pause
  exit /b 1
)
"%PY%" "%~dp0analizador\servidor.py" --abrir
if errorlevel 1 pause
