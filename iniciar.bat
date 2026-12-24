@echo off
title Pokemon Collection Launcher
cd /d "%~dp0"

echo ============================================
echo   Pokemon Collection Launcher - Navegador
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

echo [2/2] Iniciando o servidor e abrindo o navegador...
echo (Feche esta janela ou pressione Ctrl+C para parar o app.)
echo.
call npm run dev -- --open

echo.
echo Servidor encerrado.
pause