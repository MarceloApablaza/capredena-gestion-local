@echo off
chcp 65001 >nul
title Habilitar Firewall Windows - Red Local CAPREDENA (Puerto 3000)

echo ========================================================================
echo   HABILITAR ACCESO EN RED LOCAL (FIREWALL DE WINDOWS - PUERTO 3000)
echo ========================================================================
echo.
echo Nota: Ejecutar haciendo clic derecho -> "Ejecutar como administrador"
echo solo en el computador donde se ejecuta INICIAR_SERVIDOR_LOCAL.bat.
echo.

netsh advfirewall firewall delete rule name="CAPREDENA Sistema Local Puerto 3000" >nul 2>nul
netsh advfirewall firewall add rule name="CAPREDENA Sistema Local Puerto 3000" dir=in action=allow protocol=TCP localport=3000 profile=private,domain

if %ERRORLEVEL% EQU 0 (
  echo.
  echo [OK] Regla de Firewall agregada correctamente para Red Privada y Dominio.
  echo Ahora los demas computadores del centro pueden conectarse a http://IP_DE_ESTE_PC:3000
) else (
  echo.
  echo [AVISO] No se pudo agregar la regla. Haga clic derecho sobre este archivo
  echo y seleccione "Ejecutar como administrador".
)
echo.
pause
