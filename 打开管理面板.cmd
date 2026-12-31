@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0panel.ps1"
if errorlevel 1 pause
