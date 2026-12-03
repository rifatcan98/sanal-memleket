@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Sanal Memleket

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup tekrar deneyin.
  pause
  exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=9)?0:1)"
if errorlevel 1 (
  echo Node.js surumunuz eski. En az 22.9 gerekli. https://nodejs.org adresinden guncel LTS surumunu kurun.
  node -v
  pause
  exit /b 1
)

if not exist node_modules (
  echo Ilk calistirma: paketler kuruluyor...
  call npm.cmd install
)

if not exist .env (
  copy .env.example .env >nul
  echo .env dosyasi olusturuldu. TikTok kullanici adinizi bu dosyaya yazabilirsiniz.
)

set "PANEL_PORT=3000"
for /f "usebackq tokens=1,* delims==" %%a in (".env") do if /i "%%a"=="PORT" if not "%%b"=="" set "PANEL_PORT=%%b"
set "PANEL_PORT=%PANEL_PORT:"=%"
set "PANEL_PORT=%PANEL_PORT: =%"
if "%PANEL_PORT%"=="" set "PANEL_PORT=3000"

echo Yonetim paneli birazdan tarayicida acilacak: http://127.0.0.1:%PANEL_PORT%/admin/
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:%PANEL_PORT%/admin/"

call npm.cmd start
pause
