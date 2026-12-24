@echo off
title Pokemon Collection Launcher
cd /d "%~dp0"

echo ============================================
echo   Pokemon Collection Launcher
echo ============================================
echo.

if not exist node_modules (
  echo [1/2] Instalando dependencias pela primeira vez...
  call npm install
  if errorlevel 1 (
    echo.
    echo Falha ao instalar as dependencias. Verifique se o Node.js esta instalado.
    pause
    exit /b 1
  )
)

echo [2/2] Preparando e abrindo o aplicativo...
echo (Deixe esta janela aberta enquanto usa o launcher.)
echo.
call npm start

echo.
echo Launcher encerrado.
pause
