@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\push-release.ps1"
pause
