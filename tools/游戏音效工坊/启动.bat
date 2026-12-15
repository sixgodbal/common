@echo off
setlocal
cd /d "%~dp0"

where pythonw >nul 2>nul
if errorlevel 1 goto fallback

for %%f in ("*.pyw") do (
    start "" pythonw "%%~ff"
    exit /b 0
)

:fallback
start "" "index.html"
exit /b 0
