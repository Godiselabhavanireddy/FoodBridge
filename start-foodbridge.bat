@echo off
setlocal
powershell -ExecutionPolicy Bypass -File "%~dp0start-foodbridge.ps1" %*
endlocal
