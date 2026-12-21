@echo off
title DRMA
cd /d "%~dp0"
rem The settings file: the one named in config-file.txt beside this file (kept off GitHub), otherwise config.json.
set "DRMA_CONFIG=%~dp0config.json"
if exist "%~dp0config-file.txt" set /p DRMA_CONFIG=<"%~dp0config-file.txt"
if not "%DRMA_CONFIG:~1,1%"==":" set "DRMA_CONFIG=%~dp0%DRMA_CONFIG%"
set PORT=4580
for /f "usebackq" %%p in (`node -e "try{console.log(require(process.env.DRMA_CONFIG).port||4580)}catch(e){console.log(4580)}"`) do set PORT=%%p
start "" http://localhost:%PORT%
node server.js
pause
