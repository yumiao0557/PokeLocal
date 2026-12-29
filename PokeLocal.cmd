@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\pythonw.exe" goto setup
if exist "work\node_modules\ws\package.json" goto launch
:setup
call Setup.cmd || exit /b 1
:launch
start "PokeLocal" ".venv\Scripts\pythonw.exe" "work\dashboard.py"
