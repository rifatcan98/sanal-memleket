@echo off
chcp 65001 >nul
setlocal
rem Sanal Memleket - Windows baslatici.
rem Cift tiklayinca menu acilir: koyu baslat, oyunu guncelle, oyunu ve tum paketleri guncelle.
rem 15 saniye icinde secim yapilmazsa koy kendiliginden baslar.
rem
rem Not: Guncelleme bu dosyanin kendisini de degistirebilir. Windows bir .bat dosyasini calisirken
rem satir satir okudugu icin guncelleme bu dosyanin %TEMP% icindeki bir kopyasindan yapilir.

if /i "%~1"=="__guncelle" goto guncelle_calis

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

if not exist .env (
  copy .env.example .env >nul
  echo .env dosyasi olusturuldu. TikTok kullanici adinizi bu dosyaya yazabilirsiniz.
)

set "PANEL_PORT=3000"
for /f "usebackq tokens=1,* delims==" %%a in (".env") do if /i "%%a"=="PORT" if not "%%b"=="" set "PANEL_PORT=%%b"
set "PANEL_PORT=%PANEL_PORT:"=%"
set "PANEL_PORT=%PANEL_PORT: =%"
if "%PANEL_PORT%"=="" set "PANEL_PORT=3000"

if /i "%~1"=="basla" goto basla

:menu
set "SURUM=?"
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "SURUM=%%v"
echo.
echo  ==================================================
echo    SANAL MEMLEKET   - surum %SURUM%
echo  ==================================================
echo    [1] Koyu baslat
echo    [2] Oyunu guncelle, sonra baslat
echo    [3] Oyunu ve tum paketleri guncelle, sonra baslat
echo    [4] Cikis
echo  ==================================================
echo.
choice /c 1234 /n /t 15 /d 1 /m "Seciminiz [1-4]. 15 saniye icinde secmezseniz koy baslar: "
if errorlevel 4 exit /b 0
if errorlevel 3 (
  set "MOD=tum"
  goto guncelle
)
if errorlevel 2 (
  set "MOD=oyun"
  goto guncelle
)
goto basla

:guncelle
call :sunucu_acik
if not errorlevel 1 (
  echo.
  echo Koy su an baska bir pencerede acik. Guncellemeden once o pencereyi kapatin
  echo ya da icinde Ctrl+C yapin. Koy kaydiniz otomatik kaydedilir.
  pause
  goto menu
)
copy /y "%~f0" "%TEMP%\sanal-memleket-guncelle.bat" >nul
call "%TEMP%\sanal-memleket-guncelle.bat" __guncelle %MOD% "%CD%" & "%~f0" basla
exit /b

:basla
call :sunucu_acik
if not errorlevel 1 (
  echo Koy zaten acik. Yonetim paneli tarayicida aciliyor: http://127.0.0.1:%PANEL_PORT%/admin/
  start http://127.0.0.1:%PANEL_PORT%/admin/
  timeout /t 5 >nul
  exit /b 0
)

if not exist node_modules (
  echo Ilk calistirma: paketler kuruluyor...
  call npm.cmd install
)

echo Yonetim paneli birazdan tarayicida acilacak: http://127.0.0.1:%PANEL_PORT%/admin/
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:%PANEL_PORT%/admin/"

call npm.cmd start
pause
exit /b

rem Sunucu bu bilgisayarda calisiyor mu? Calisiyorsa errorlevel 0, calismiyorsa 1.
:sunucu_acik
node -e "require('http').get('http://127.0.0.1:%PANEL_PORT%/api/state',()=>process.exit(0)).on('error',()=>process.exit(1)).setTimeout(1500,()=>process.exit(1))"
exit /b %errorlevel%


rem ======================================================================
rem Guncelleme. Bu bolum baslat.bat'in %TEMP% icindeki kopyasindan calisir.
rem   %2 = oyun (git pull + npm install) ya da tum (+ npm update)
rem   %3 = proje klasoru
rem ======================================================================
:guncelle_calis
set "MOD=%~2"
cd /d "%~3"
title Sanal Memleket - guncelleme
echo.
echo ===== Guncelleme basladi =====

where git >nul 2>nul
if errorlevel 1 goto git_yok
git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 goto git_yok

rem package-lock.json'u npm kendisi uretir. Yerel degisikligi git pull'u durdurmasin.
git ls-files --error-unmatch package-lock.json >nul 2>nul
if errorlevel 1 (
  if exist package-lock.json del package-lock.json
) else (
  git checkout -- package-lock.json >nul 2>nul
)

rem Elle degistirilmis dosya varsa sormadan dokunma.
set "DEGISIK="
for /f "delims=" %%f in ('git status --porcelain --untracked-files^=no') do set "DEGISIK=1"
if defined DEGISIK goto degisik_var

:git_cek
set "DAL="
for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "DAL=%%b"
if /i not "%DAL%"=="main" (
  echo Su an "%DAL%" dalindasiniz, main dalina geciliyor...
  git checkout main
  if errorlevel 1 goto hata
)

set "ESKI=?"
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "ESKI=%%v"
echo.
echo Yeni surum indiriliyor: git pull
git pull --ff-only
if errorlevel 1 goto hata
set "YENI=?"
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "YENI=%%v"

call :paketler
if errorlevel 1 goto hata

echo.
if "%ESKI%"=="%YENI%" (
  echo Oyun zaten guncel: surum %YENI%
) else (
  echo Oyun guncellendi: surum %ESKI% yerine %YENI%. Yenilikler CHANGELOG.md dosyasinda.
)
echo ===== Guncelleme bitti, koy baslatiliyor =====
timeout /t 5 >nul
exit /b 0

rem npm install ve secildiyse npm update.
:paketler
echo.
echo Paketler kuruluyor: npm install
call npm.cmd install
if errorlevel 1 exit /b 1
if /i not "%MOD%"=="tum" exit /b 0
echo.
echo Tum paketler guncelleniyor: npm update
call npm.cmd update
if errorlevel 1 exit /b 1
echo.
echo TikTok baglanti paketinin surumu:
call npm.cmd ls tiktok-live-connector
exit /b 0

:degisik_var
echo.
echo Proje dosyalarinda elle yapilmis degisiklikler var:
git status --short --untracked-files=no
echo.
echo Koy kaydiniz, .env ve config\local.json bunlardan etkilenmez.
echo   [E] Degisiklikleri kenara koy ve guncelle. Geri almak icin: git stash pop
echo   [H] Guncellemeden koyu baslat
choice /c EH /n /m "Seciminiz [E/H]: "
if errorlevel 2 exit /b 0
git stash push -m "baslat.bat guncellemesi oncesi"
if errorlevel 1 goto hata
goto git_cek

:git_yok
echo.
echo Git bulunamadi ya da bu klasor git ile indirilmemis, ornegin ZIP ile indirilmis.
echo   - Git ile indirdiyseniz: https://git-scm.com adresinden Git'i kurun ve tekrar deneyin.
echo   - ZIP ile indirdiyseniz: GitHub'dan yeni ZIP'i indirip yeni bir klasore cikarin,
echo     eski klasordeki data klasorunu ve .env dosyasini yeni klasore kopyalayin.
if /i "%MOD%"=="tum" (
  echo.
  echo Oyun guncellenemedi ama paketler yine de guncelleniyor.
  call :paketler
  if errorlevel 1 goto hata
)
echo.
pause
exit /b 1

:hata
echo.
echo Guncelleme yapilamadi. Yukaridaki mesaja bakin.
echo Internet baglantinizi kontrol edin. Sorun surerse docs\KURULUM.md - Sorun giderme.
echo Bir tusa basinca koy mevcut surumle baslar.
pause
exit /b 1
