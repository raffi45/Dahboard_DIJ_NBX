@echo off
cd /d "%~dp0"
python tools\build_data.py
if errorlevel 1 (echo. & echo GAGAL - pastikan Python dan openpyxl terpasang: pip install openpyxl & pause & exit /b 1)
start "" "dashboard\index.html"
pause
