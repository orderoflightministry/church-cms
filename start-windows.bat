@echo off
title DRMA
cd /d "%~dp0"
start "" http://localhost:4580
node server.js
pause
