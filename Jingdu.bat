@echo off
setlocal
set "PAGE=%~dp0index.html"
set "URL=file:///%PAGE:\=/%"

set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" goto run
set "EDGE=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" goto run
set "EDGE=%LocalAppData%\Microsoft\Edge\Application\msedge.exe"
if exist "%EDGE%" goto run
set "EDGE=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if exist "%EDGE%" goto run
set "EDGE=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if exist "%EDGE%" goto run

echo Microsoft Edge or Google Chrome was not found.
echo Please install Edge, then run this file again. See the notes file.
pause
exit /b 1

:run
start "" "%EDGE%" --app="%URL%"
exit /b 0
