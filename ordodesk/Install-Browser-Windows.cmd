@echo off
cd /d "%~dp0"
echo Install the Qt WebEngine runtime from PySide6.
echo This setup step downloads the runtime unless local wheels are provided.
echo No installation will run until you continue.
pause
where py >nul 2>nul
if %errorlevel% equ 0 (
  py -3 -m pip install -r requirements.txt
) else (
  python -m pip install -r requirements.txt
)
pause
