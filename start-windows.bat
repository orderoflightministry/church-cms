@echo off
title DRMA
cd /d "%~dp0"
set PORT=4580
for /f "usebackq" %%p in (`node -e "try{console.log(require('./config.json').port||4580)}catch(e){console.log(4580)}"`) do set PORT=%%p
start "" http://localhost:%PORT%
node server.js
pause
