@echo off
cd /d "%~dp0"
set "PATH=%ProgramFiles%
odejs;%PATH%"
start "" cmd /c "timeout /t 6 >nul & start http://localhost:3210"
call npm run dev
pause
