@echo off
setlocal
cd /d "%~dp0"
title Student Profile Website Launcher
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -NoExit -File "%~dp0START WEBSITE.ps1"
