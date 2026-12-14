@echo off
chcp 65001 >nul
setlocal
rem Sanal Memleket - Windows baslatici.
rem Cift tiklayinca menu acilir: koyu iPad / tablet tuneliyle ya da yalnizca bu bilgisayarda
rem baslat, TikTok kullanici adini degistir, oyunu guncelle.
rem 15 saniye icinde secim yapilmazsa koy tunelle kendiliginden baslar.
rem TikTok kullanici adi bos ise ilk acilista sorulur ve .env dosyasina yazilir.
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
set "PANEL_PORT=%PANEL_PORT:'=%"
set "PANEL_PORT=%PANEL_PORT: =%"
if "%PANEL_PORT%"=="" set "PANEL_PORT=3000"

rem TUNNEL=1: sunucu cloudflared ile iPad / tablet icin bir internet adresi acar (src/tunnel.js).
if not defined TUNNEL set "TUNNEL=1"
if /i "%~1"=="basla" goto basla

rem Kullanici adi yazilmamissa ilk acilista sor.
call :tiktok_oku
if not defined TT_AD node scripts\tiktok-hesap.js --bossa

:menu
call :tiktok_oku
set "TT_YAZI=yazilmamis - koy yalnizca simulatorle calisir"
if defined TT_AD set "TT_YAZI=@%TT_AD%"
set "SURUM=?"
for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "SURUM=%%v"
echo.
echo  ==================================================
echo    SANAL MEMLEKET   - surum %SURUM%
echo    TikTok hesabi: %TT_YAZI%
echo  ==================================================
echo    [1] Koyu baslat - iPad / tablet icin tunelle
echo    [2] Koyu baslat - yalnizca bu bilgisayarda
echo    [3] TikTok kullanici adini degistir
echo    [4] Oyunu guncelle, sonra baslat
echo    [5] Oyunu ve tum paketleri guncelle, sonra baslat
echo    [6] Cikis
echo  ==================================================
echo.
choice /c 123456 /n /t 15 /d 1 /m "Seciminiz [1-6]. 15 saniye icinde secmezseniz koy tunelle baslar: "
if errorlevel 6 exit /b 0
if errorlevel 5 (
  set "MOD=tum"
  goto guncelle
)
if errorlevel 4 (
  set "MOD=oyun"
  goto guncelle
)
if errorlevel 3 (
  node scripts\tiktok-hesap.js
  goto menu
)
if errorlevel 2 (
  set "TUNNEL=0"
  goto basla
)
set "TUNNEL=1"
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

if "%TUNNEL%"=="1" call :cloudflared_hazirla
if "%TUNNEL%"=="1" (
  echo.
  echo iPad / tablet adresi birkac saniye icinde bu pencerede ve yonetim panelinde yazacak.
  echo Panelde adresin karekodu da var: iPad kamerasiyla okutup Safari'de acin.
  echo.
)

echo Yonetim paneli birazdan tarayicida acilacak: http://127.0.0.1:%PANEL_PORT%/admin/
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:%PANEL_PORT%/admin/"

call npm.cmd start
pause
exit /b

rem .env dosyasindaki TikTok kullanici adini TT_AD degiskenine okur (bos olabilir).
:tiktok_oku
set "TT_AD="
for /f "usebackq tokens=1,* delims==" %%a in (".env") do if /i "%%a"=="TIKTOK_USERNAME" set "TT_AD=%%b"
if defined TT_AD set "TT_AD=%TT_AD:"=%"
if defined TT_AD set "TT_AD=%TT_AD:'=%"
if defined TT_AD set "TT_AD=%TT_AD: =%"
if defined TT_AD set "TT_AD=%TT_AD:@=%"
exit /b 0

rem Tunel icin cloudflared kurulu mu? Degilse winget ile kurmayi onerir.
rem Kurulamazsa TUNNEL=0 olur ve koy yalnizca bu bilgisayarda acilir.
:cloudflared_hazirla
where cloudflared >nul 2>nul
if not errorlevel 1 exit /b 0
if exist "%ProgramFiles(x86)%\cloudflared\cloudflared.exe" exit /b 0
if exist "%ProgramFiles%\cloudflared\cloudflared.exe" exit /b 0
if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe" exit /b 0
echo.
echo iPad / tablet tuneli icin cloudflared programi gerekli ama kurulu degil.
echo Cloudflare'in ucretsiz programidir, bir kez kurulur.
choice /c EH /n /m "Simdi kurulsun mu? [E/H]: "
if errorlevel 2 goto cloudflared_yok
where winget >nul 2>nul
if errorlevel 1 goto cloudflared_yok
winget install --id Cloudflare.cloudflared -e --accept-source-agreements --accept-package-agreements
if errorlevel 1 goto cloudflared_yok
echo cloudflared kuruldu.
exit /b 0

:cloudflared_yok
echo.
echo cloudflared kurulamadi. Elle kurmak icin: docs\INTERNET.md
echo Koy tunelsiz, yalnizca bu bilgisayarda aciliyor.
set "TUNNEL=0"
timeout /t 5 >nul
exit /b 0

rem Sunucu bu bilgisayarda calisiyor mu? Calisiyorsa errorlevel 0, calismiyorsa 1.
rem Yalnizca portun cevap vermesi yetmez: cevap 200 olmali ve koy verisi (grid, buildings) icermeli;
rem ayni portu kullanan baska bir program koy sanilmaz.
:sunucu_acik
node -e "require('http').get('http://127.0.0.1:%PANEL_PORT%/api/state',r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>{try{const s=JSON.parse(b);process.exit(r.statusCode===200&&s&&s.grid&&Array.isArray(s.buildings)?0:1)}catch(e){process.exit(1)}})}).on('error',()=>process.exit(1)).setTimeout(1500,()=>process.exit(1))"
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

rem ZIP ile indirilmis klasor (.git yok): Git olmadan, GitHub'dan ZIP indirerek guncellenir.
if not exist .git goto zip_guncelle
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

rem Klasor git ile indirilmis ama Git calismiyor.
:git_yok
echo.
echo Bu klasor git ile indirilmis ama Git bulunamadi ya da calismiyor.
echo https://git-scm.com adresinden Git'i kurun ve tekrar deneyin.
if /i "%MOD%"=="tum" (
  echo.
  echo Oyun guncellenemedi ama paketler yine de guncelleniyor.
  call :paketler
  if errorlevel 1 goto hata
)
echo.
echo Bir tusa basinca koy mevcut surumle baslar.
pause
exit /b 1

rem ZIP ile indirilmis klasor: scripts\zip-guncelle.js yeni ZIP'i indirip dosyalari yazar.
rem data, .env ve config\local.json'a dokunmaz.
:zip_guncelle
echo.
echo Bu klasor ZIP ile indirilmis. Yeni surum Git olmadan, GitHub'dan indiriliyor.
node scripts\zip-guncelle.js
if errorlevel 1 goto hata
call :paketler
if errorlevel 1 goto hata
echo.
echo ===== Guncelleme bitti, koy baslatiliyor =====
timeout /t 5 >nul
exit /b 0

:hata
echo.
echo Guncelleme yapilamadi. Yukaridaki mesaja bakin.
echo Internet baglantinizi kontrol edin. Sorun surerse docs\KURULUM.md - Sorun giderme.
echo Bir tusa basinca koy mevcut surumle baslar.
pause
exit /b 1
