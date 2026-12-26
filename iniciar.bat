@echo off
title Pokemon Collection Launcher
cd /d "%~dp0"

echo ============================================
echo   Pokemon Collection Launcher
echo ============================================
echo.

set INSTALAR=
if not exist node_modules\@thenick775\mgba-wasm set INSTALAR=1
if not exist node_modules\pokesprite-images set INSTALAR=1
if not exist node_modules\electron\dist\electron.exe set INSTALAR=1
if defined INSTALAR (
  echo [1/2] Instalando dependencias ...
  call npm install
  if errorlevel 1 (
    echo.
    echo Falha ao instalar as dependencias. Verifique se o Node.js esta instalado.
    pause
    exit /b 1
  )
)

rem Nada mudou desde a ultima vez: abre direto.
node scripts\build-needed.mjs
if not errorlevel 1 goto abrir

echo [2/2] Preparando... esta janela fecha sozinha.
node scripts\build-savetool.mjs
call npm run build >nul
if errorlevel 1 (
  echo.
  echo Falha ao preparar o aplicativo.
  call npm run build
  pause
  exit /b 1
)
node scripts\build-needed.mjs feito

:abrir
rem O aplicativo abre por conta propria: nenhuma janela preta fica aberta atras dele.
start "" node_modules\electron\dist\electron.exe .
