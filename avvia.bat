@echo off
REM ==========================================================
REM  Studio Hub - avvio con doppio clic
REM  Installa le dipendenze se mancano, avvia il sito e apre
REM  il browser. Chiudi questa finestra per fermare il sito.
REM ==========================================================
setlocal
title Studio Hub
cd /d "%~dp0"

set "PORT=3000"
set "URL=http://localhost:%PORT%"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRORE] Node.js non trovato. Installalo da https://nodejs.org e riprova.
  pause
  exit /b 1
)

REM Se il sito e' gia' acceso, apre solo il browser
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing '%URL%/api/db' -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  echo Studio Hub e' gia' in esecuzione: apro il browser.
  if not defined NO_BROWSER start "" "%URL%"
  exit /b 0
)

if not exist "node_modules\" (
  echo Prima esecuzione: installo le dipendenze, attendi qualche minuto...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERRORE] Installazione delle dipendenze non riuscita.
    pause
    exit /b 1
  )
)

REM Apre il browser appena il sito risponde (in background)
if not defined NO_BROWSER (
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 180; $i++) { try { Invoke-WebRequest -UseBasicParsing '%URL%/api/db' -TimeoutSec 2 | Out-Null; Start-Process '%URL%'; break } catch { Start-Sleep -Seconds 1 } }"
)

echo.
echo  Studio Hub in avvio su %URL%
echo  Il browser si aprira' da solo. Chiudi questa finestra per fermare il sito.
echo.
call npm run dev -- -p %PORT%

echo.
echo Il sito si e' fermato.
pause
