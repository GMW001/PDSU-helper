@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not exist "node_modules\electron\dist\electron.exe" (
  echo [!] 未找到 Electron 运行时，正在安装依赖...
  echo     首次运行需要联网下载约 100MB，请耐心等待。
  echo.
  set "npm_config_cache=%~dp0.npm-cache"
  set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo [X] 依赖安装失败。请确认已安装 Node.js 并能访问 npm 源。
    pause
    exit /b 1
  )
)

echo 启动 OJ 批量提交器...
start "" "node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0
