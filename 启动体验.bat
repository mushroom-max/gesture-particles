@echo off
chcp 65001 >nul
title Gesture Particles
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo 没有找到 Node.js / npm。
  echo 请先安装 Node.js 22.12 或更高版本：
  echo https://nodejs.org/
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo 正在安装依赖，首次运行可能需要几分钟...
  call npm install
  if errorlevel 1 (
    echo.
    echo 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

echo.
echo 正在启动本地体验，浏览器会自动打开...
echo 关闭此窗口即可停止服务。
echo.

call npm run dev -- --open
pause
