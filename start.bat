@echo off
chcp 65001 >nul
cd /d "%~dp0"
title AI 麻将 · 本地版
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 server.py
  goto end
)
where python >nul 2>nul
if %errorlevel%==0 (
  python server.py
  goto end
)
echo.
echo 没找到 Python。请先安装：https://www.python.org/downloads/
echo 安装界面第一页一定要勾上「Add python.exe to PATH」，装好后再双击 start.bat。
:end
echo.
pause
