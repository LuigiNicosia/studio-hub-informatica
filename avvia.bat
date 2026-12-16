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
REM Il sito ascolta solo su 127.0.0.1 (questo PC): i controlli usano quell'indirizzo, perche'
REM "localhost" puo' provare prima IPv6 e superare il tempo massimo.
set "CHECK=http://127.0.0.1:%PORT%/api/db"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERRORE] Node.js non trovato. Installalo da https://nodejs.org e riprova.
  pause
  exit /b 1
)

REM Se il sito e' gia' acceso, apre solo il browser
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing '%CHECK%' -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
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
  start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 180; $i++) { try { Invoke-WebRequest -UseBasicParsing '%CHECK%' -TimeoutSec 2 | Out-Null; Start-Process '%URL%'; break } catch { Start-Sleep -Seconds 1 } }"
)

REM "avvia.bat dev" = modalita' sviluppo (ricarica a caldo, ma ogni pagina viene compilata
REM al primo clic). Senza argomenti = modalita' veloce: build ottimizzata, link precaricati.
if /i "%~1"=="dev" goto :dev

REM Ricompila solo se il codice e' piu' recente dell'ultima build
powershell -NoProfile -Command "$b = Get-Item '.next\BUILD_ID' -ErrorAction SilentlyContinue; if (-not $b) { exit 1 }; $src = @(Get-ChildItem src, public -Recurse -File -ErrorAction SilentlyContinue) + @(Get-Item package.json, package-lock.json, next.config.ts, tsconfig.json -ErrorAction SilentlyContinue); if ($src | Where-Object { $_.LastWriteTime -gt $b.LastWriteTime }) { exit 1 } else { exit 0 }"
if errorlevel 1 (
  echo Preparo la versione ottimizzata del sito, serve circa un minuto...
  call npm run build
  if errorlevel 1 (
    echo [ATTENZIONE] Build non riuscita: avvio in modalita' sviluppo.
    goto :dev
  )
)

echo.
echo  Studio Hub in avvio su %URL%
echo  Il browser si aprira' da solo. Chiudi questa finestra per fermare il sito.
echo.
call npm run start -- -p %PORT%
goto :end

:dev
echo.
echo  Studio Hub in avvio su %URL% (modalita' sviluppo)
echo  Il browser si aprira' da solo. Chiudi questa finestra per fermare il sito.
echo.
call npm run dev -- -p %PORT%

:end

echo.
echo Il sito si e' fermato.
pause
