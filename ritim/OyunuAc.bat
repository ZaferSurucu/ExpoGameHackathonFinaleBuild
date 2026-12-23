@echo off
title GEON Ritim
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0sunucu.ps1" %*
if errorlevel 1 pause
