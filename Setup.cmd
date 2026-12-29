@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto tools
where npm >nul 2>nul || goto tools
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)" || goto tools
if exist ".venv\Scripts\python.exe" goto install
where py >nul 2>nul
if errorlevel 1 (
 python -m venv .venv || goto tools
) else (
 py -3 -m venv .venv || goto tools
)
:install
".venv\Scripts\python.exe" -m pip install --only-binary=:all: -r requirements.txt || goto failed
pushd work
call npm ci --omit=dev --ignore-scripts --no-fund --no-audit
if errorlevel 1 goto failed
popd
.venv\Scripts\python.exe work\fetch_sprites.py
echo Ready. Open PokeLocal.cmd and load the extension folder in Chrome.
exit /b 0
:tools
echo Install Python 3.12 or 3.13 and Node.js 22 or newer with npm. Reopen Setup.cmd.
:failed
echo Setup failed. Review the message above.
pause
exit /b 1
