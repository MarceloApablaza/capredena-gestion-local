@echo off
chcp 65001 >nul
title Servidor Local CAPREDENA Limache (Red LAN)
cd /d "%~dp0"

echo ========================================================================
echo   CAPREDENA LIMACHE - SISTEMA DIETOTERAPEUTICO EN RED LOCAL (LAN)
echo ========================================================================
echo.

where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
  echo [ERROR] No se encontro Node.js instalado en este computador.
  echo Descarguelo desde https://nodejs.org (version LTS) e intente nuevamente.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [INFO] Instalando dependencias locales por primera vez...
  call npm.cmd install
)

echo [INFO] Iniciando servidor local compartido en red (puerto 3000)...
echo [INFO] Mantenga esta ventana abierta mientras las nutricionistas y produccion usen el sistema.
echo [INFO] Cuando el servidor arranque, se actualizara automaticamente ABRIR_SISTEMA_DESDE_RED.html.
echo.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3000"
node server.js

echo.
echo El servidor se ha detenido.
pause
