@echo off
rem Opens the game full screen in Edge or Chrome (sound works without a click).
rem Press Alt+F4 to quit.
setlocal
set "PAGE=%~dp0index.html"
set "PAGE=file:///%PAGE:\=/%"
set "DATA=%LOCALAPPDATA%\HoukagoBancho"
set "OPTS=--app="%PAGE%" --start-fullscreen --autoplay-policy=no-user-gesture-required --no-first-run --user-data-dir="%DATA%""
for %%B in (
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
) do if exist %%B (
  start "" %%B %OPTS%
  exit /b
)
start "" "%~dp0index.html"
