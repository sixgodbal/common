@echo off
cd /d "%~dp0"

python -c "import openpyxl" >nul 2>&1
if errorlevel 1 (
    echo Installing openpyxl...
    python -m pip install openpyxl
)

python shape_viewer.py
if errorlevel 1 pause
