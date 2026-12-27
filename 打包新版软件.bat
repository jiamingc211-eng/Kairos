@echo off
chcp 65001 >nul
echo ============================================
echo   Kairos 科研工作平台 一键构建与打包脚本
echo ============================================
echo.
set CSC_IDENTITY_AUTO_DISCOVERY=false
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/

echo [1/2] 正在编译前端界面与 Electron 主进程...
call npm.cmd run build
if errorlevel 1 (
  echo 编译失败，请检查上方报错信息。
  pause
  exit /b 1
)

echo.
echo [2/2] 正在打包 Windows 安装版与绿色便携版 (.exe)...
call npx.cmd electron-builder --win --publish never
if errorlevel 1 (
  echo 打包失败，请检查上方报错信息。
  pause
  exit /b 1
)

echo.
echo ============================================
echo   打包完成！新版安装包已输出到 release 文件夹
echo ============================================
start "" "%~dp0release"
pause
