@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0control.ps1" Start
if errorlevel 1 pause
