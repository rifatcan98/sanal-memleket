#!/bin/bash
# Sanal Memleket - macOS baslatici (Windows'taki baslat.bat'in karsiligi).
# Finder'da cift tiklayinca Terminal'de menu acilir: koyu iPad / tablet tuneliyle ya da yalnizca
# bu bilgisayarda baslat, TikTok kullanici adini degistir, oyunu guncelle, Masaustune uygulama
# simgesi olustur. 15 saniye icinde secim yapilmazsa koy tunelle kendiliginden baslar.
# TikTok kullanici adi bos ise ilk acilista sorulur ve .env dosyasina yazilir.
#
# Not: Guncelleme bu dosyanin kendisini de degistirebilir. bash bir betigi calisirken satir satir
# okudugu icin butun kod ana() fonksiyonunun icindedir: bash fonksiyonu bastan sona okuyup oyle
# calistirir. Guncellemeden sonra yeni dosya "exec" ile bastan acilir.
# macOS'taki bash 3.2'dir: ${x,,}, declare -A, mapfile gibi bash 4 ozellikleri kullanilmaz.

ana() {
  cd "$(dirname "$0")" || exit 1
  BETIK="$PWD/$(basename "$0")"
  printf '\033]0;Sanal Memleket\007'

  # ZIP ile indirilen klasordeki "internetten indirildi" (karantina) isaretini kaldir; bu dosya bir
  # kez acildiktan sonra macOS klasordeki diger dosyalar ve guncellemeler icin tekrar sormasin.
  if command -v xattr >/dev/null 2>&1; then
    xattr -dr com.apple.quarantine "$PWD" 2>/dev/null
  fi

  # Finder'dan acilan Terminal'de Homebrew ve Node.js yolu eksik olabilir.
  PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin"
  if [ -z "$(command -v node)" ] && [ -s "$HOME/.nvm/nvm.sh" ]; then
    . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
  fi
  export PATH

  if [ -z "$(command -v node)" ]; then
    echo "Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu (macOS kurulum dosyasi) kurup tekrar deneyin."
    open "https://nodejs.org" 2>/dev/null
    bekle
    exit 1
  fi

  if ! node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=9)?0:1)"; then
    echo "Node.js surumunuz eski. En az 22.9 gerekli. https://nodejs.org adresinden guncel LTS surumunu kurun."
    node -v
    bekle
    exit 1
  fi

  if [ ! -f .env ]; then
    cp .env.example .env
    echo ".env dosyasi olusturuldu. TikTok kullanici adinizi bu dosyaya yazabilirsiniz."
  fi

  PANEL_PORT="$(env_oku PORT)"
  [ -n "$PANEL_PORT" ] || PANEL_PORT=3000

  # Menuden indirilen cloudflared (Homebrew yoksa) bu klasorde durur; sunucu oradan calistirir.
  if [ -x "$PWD/.araclar/cloudflared" ] && [ -z "$CLOUDFLARED_PATH" ]; then
    export CLOUDFLARED_PATH="$PWD/.araclar/cloudflared"
  fi

  # TUNNEL=1: sunucu cloudflared ile iPad / tablet icin bir internet adresi acar (src/tunnel.js).
  [ -n "$TUNNEL" ] || TUNNEL=1
  export TUNNEL
  if [ "$1" = "basla" ]; then
    basla
    exit
  fi

  # Kullanici adi yazilmamissa ilk acilista sor.
  tiktok_oku
  [ -n "$TT_AD" ] || node scripts/tiktok-hesap.js --bossa

  while true; do
    tiktok_oku
    TT_YAZI="yazilmamis - koy yalnizca simulatorle calisir"
    [ -n "$TT_AD" ] && TT_YAZI="@$TT_AD"
    SURUM="$(node -p "require('./package.json').version" 2>/dev/null)"
    echo
    echo " =================================================="
    echo "   SANAL MEMLEKET   - surum ${SURUM:-?}"
    echo "   TikTok hesabi: $TT_YAZI"
    echo " =================================================="
    echo "   [1] Koyu baslat - iPad / tablet icin tunelle"
    echo "   [2] Koyu baslat - yalnizca bu bilgisayarda"
    echo "   [3] TikTok kullanici adini degistir"
    echo "   [4] Oyunu guncelle, sonra baslat"
    echo "   [5] Oyunu ve tum paketleri guncelle, sonra baslat"
    echo "   [6] Masaustune uygulama simgesi olustur"
    echo "   [7] Cikis"
    echo " =================================================="
    echo
    SECIM=""
    printf "Seciminiz [1-7]. 15 saniye icinde secmezseniz koy tunelle baslar: "
    read -r -n 1 -t 15 SECIM
    echo
    # Tek tus okunur; kullanici aliskanlikla "3" + Enter yazarsa Enter klavyede bekler ve bir
    # sonraki soruyu (TikTok adi) bos gecer. Bekleyen Enter burada temizlenir.
    [ -z "$SECIM" ] || klavyeyi_bosalt
    [ -n "$SECIM" ] || SECIM=1
    case "$SECIM" in
      1) TUNNEL=1; basla; exit ;;
      2) TUNNEL=0; basla; exit ;;
      3) node scripts/tiktok-hesap.js ;;
      4) guncelle oyun ;;
      5) guncelle tum ;;
      6) uygulama_olustur ;;
      7) exit 0 ;;
      *) echo "Gecersiz secim: $SECIM" ;;
    esac
  done
}

# Klavyede bekleyen tuslari (menude secimden sonra basilan Enter) okuyup atar. macOS bash 3.2'de
# read -t kesirli sure almaz; 1 saniye icinde gelen tuslar atilir.
klavyeyi_bosalt() {
  while read -r -s -n 1 -t 1 _; do :; done
}

# "Bir tusa basin" (Windows'taki pause).
bekle() {
  printf "Devam etmek icin bir tusa basin..."
  read -r -n 1 -s
  echo
}

# .env dosyasindaki bir degeri okur (tirnak, bosluk ve Windows satir sonu atilir).
env_oku() {
  [ -f .env ] || return 0
  grep -E "^[[:space:]]*$1[[:space:]]*=" .env | tail -n 1 | cut -d= -f2- | tr -d "\"' \r"
}

# .env dosyasindaki TikTok kullanici adini TT_AD degiskenine okur (bos olabilir).
tiktok_oku() {
  TT_AD="$(env_oku TIKTOK_USERNAME | tr -d '@')"
}

# Sunucu bu bilgisayarda calisiyor mu? Calisiyorsa 0, calismiyorsa 1.
# Yalnizca portun cevap vermesi yetmez: cevap 200 olmali ve koy verisi (grid, buildings) icermeli;
# ayni portu kullanan baska bir program koy sanilmaz.
sunucu_acik() {
  node -e "require('http').get('http://127.0.0.1:$PANEL_PORT/api/state',r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>{try{const s=JSON.parse(b);process.exit(r.statusCode===200&&s&&s.grid&&Array.isArray(s.buildings)?0:1)}catch(e){process.exit(1)}})}).on('error',()=>process.exit(1)).setTimeout(1500,()=>process.exit(1))"
}

basla() {
  export TUNNEL
  if sunucu_acik; then
    echo "Koy zaten acik. Yonetim paneli tarayicida aciliyor: http://127.0.0.1:$PANEL_PORT/admin/"
    open "http://127.0.0.1:$PANEL_PORT/admin/"
    sleep 5
    exit 0
  fi

  if [ ! -d node_modules ]; then
    echo "Ilk calistirma: paketler kuruluyor..."
    npm install
  fi

  [ "$TUNNEL" = "1" ] && cloudflared_hazirla
  if [ "$TUNNEL" = "1" ]; then
    echo
    echo "iPad / tablet adresi birkac saniye icinde bu pencerede ve yonetim panelinde yazacak."
    echo "Panelde adresin karekodu da var: iPad kamerasiyla okutup Safari'de acin."
    echo
  fi

  echo "Yonetim paneli birazdan tarayicida acilacak: http://127.0.0.1:$PANEL_PORT/admin/"
  echo "Koyu kapatmak icin bu pencerede Ctrl+C yapin. Koy kaydiniz otomatik kaydedilir."
  (sleep 2; open "http://127.0.0.1:$PANEL_PORT/admin/") &

  # Ctrl+C sunucuyu kapatir; betik durmaz, asagidaki "bir tusa basin" satirina gecer.
  trap ':' INT
  npm start
  trap - INT
  bekle
  exit 0
}

# Tunel icin cloudflared kurulu mu? Degilse Homebrew ile ya da indirerek kurmayi onerir.
# Kurulamazsa TUNNEL=0 olur ve koy yalnizca bu bilgisayarda acilir.
cloudflared_hazirla() {
  [ -n "$CLOUDFLARED_PATH" ] && [ -x "$CLOUDFLARED_PATH" ] && return 0
  [ -n "$(command -v cloudflared)" ] && return 0
  echo
  echo "iPad / tablet tuneli icin cloudflared programi gerekli ama kurulu degil."
  echo "Cloudflare'in ucretsiz programidir, bir kez kurulur."
  printf "Simdi kurulsun mu? [E/H]: "
  CEVAP=""
  read -r -n 1 CEVAP
  echo
  case "$CEVAP" in
    e|E) ;;
    *) cloudflared_yok; return 0 ;;
  esac
  if [ -n "$(command -v brew)" ]; then
    if brew install cloudflared && [ -n "$(command -v cloudflared)" ]; then
      echo "cloudflared kuruldu."
      return 0
    fi
  fi
  # Homebrew yoksa: Cloudflare'in GitHub sayfasindan bu klasordeki .araclar icine indirilir.
  MIMARI="amd64"
  [ "$(uname -m)" = "arm64" ] && MIMARI="arm64"
  echo "cloudflared indiriliyor..."
  mkdir -p .araclar
  if curl -fL --progress-bar "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-$MIMARI.tgz" -o .araclar/cloudflared.tgz \
    && tar -xzf .araclar/cloudflared.tgz -C .araclar \
    && chmod +x .araclar/cloudflared \
    && .araclar/cloudflared --version >/dev/null 2>&1; then
    rm -f .araclar/cloudflared.tgz
    export CLOUDFLARED_PATH="$PWD/.araclar/cloudflared"
    echo "cloudflared kuruldu."
    return 0
  fi
  rm -f .araclar/cloudflared.tgz
  cloudflared_yok
}

cloudflared_yok() {
  echo
  echo "cloudflared kurulamadi. Elle kurmak icin: docs/INTERNET.md"
  echo "Koy tunelsiz, yalnizca bu bilgisayarda aciliyor."
  TUNNEL=0
  export TUNNEL
  sleep 5
}

# Masaustune "Sanal Memleket" uygulamasi olusturur. Uygulama bu dosyayi Terminal'de acar;
# Dock'a ya da Uygulamalar klasorune suruklenebilir.
uygulama_olustur() {
  HEDEF="$HOME/Desktop/Sanal Memleket.app"
  YOL="$(printf '%s' "$BETIK" | sed 's/\\/\\\\/g; s/"/\\"/g')"
  rm -rf "$HEDEF"
  if osacompile -o "$HEDEF" -e "do shell script \"open -a Terminal \" & quoted form of \"$YOL\""; then
    # Indirilen dosyalardaki "internetten indirildi" isaretini kaldir (Gatekeeper tekrar sormasin).
    xattr -d com.apple.quarantine "$BETIK" 2>/dev/null
    echo
    echo "Masaustune \"Sanal Memleket\" uygulamasi olusturuldu."
    echo "Cift tiklayinca bu menu acilir. Dock'a surukleyip sabitleyebilirsiniz."
    echo "Oyun klasorunu tasirsaniz uygulamayi bu menuden yeniden olusturun."
  else
    echo "Uygulama olusturulamadi. Bunun yerine baslat.command dosyasina cift tiklayabilirsiniz."
  fi
  bekle
}

guncelle() {
  MOD="$1"
  if sunucu_acik; then
    echo
    echo "Koy su an baska bir pencerede acik. Guncellemeden once o pencereyi kapatin"
    echo "ya da icinde Ctrl+C yapin. Koy kaydiniz otomatik kaydedilir."
    bekle
    return 0
  fi
  printf '\033]0;Sanal Memleket - guncelleme\007'
  echo
  echo "===== Guncelleme basladi ====="
  if [ ! -d .git ]; then
    zip_guncelle
  elif [ -z "$(command -v git)" ] || ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git_yok
  else
    git_guncelle
  fi
  # Guncelleme bu dosyayi degistirmis olabilir: yeni dosya bastan acilir ve koy baslar.
  exec /bin/bash "$BETIK" basla
}

git_guncelle() {
  # package-lock.json'u npm kendisi uretir. Yerel degisikligi git pull'u durdurmasin.
  if git ls-files --error-unmatch package-lock.json >/dev/null 2>&1; then
    git checkout -- package-lock.json >/dev/null 2>&1
  else
    rm -f package-lock.json
  fi

  # Elle degistirilmis dosya varsa sormadan dokunma.
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo
    echo "Proje dosyalarinda elle yapilmis degisiklikler var:"
    git status --short --untracked-files=no
    echo
    echo "Koy kaydiniz, .env ve config/local.json bunlardan etkilenmez."
    echo "  [E] Degisiklikleri kenara koy ve guncelle. Geri almak icin: git stash pop"
    echo "  [H] Guncellemeden koyu baslat"
    printf "Seciminiz [E/H]: "
    CEVAP=""
    read -r -n 1 CEVAP
    echo
    case "$CEVAP" in
      e|E) git stash push -m "baslat.command guncellemesi oncesi" || { hata; return; } ;;
      *) return 0 ;;
    esac
  fi

  DAL="$(git rev-parse --abbrev-ref HEAD)"
  if [ "$DAL" != "main" ]; then
    echo "Su an \"$DAL\" dalindasiniz, main dalina geciliyor..."
    git checkout main || { hata; return; }
  fi

  ESKI="$(node -p "require('./package.json').version")"
  echo
  echo "Yeni surum indiriliyor: git pull"
  git pull --ff-only || { hata; return; }
  YENI="$(node -p "require('./package.json').version")"

  paketler || { hata; return; }

  echo
  if [ "$ESKI" = "$YENI" ]; then
    echo "Oyun zaten guncel: surum $YENI"
  else
    echo "Oyun guncellendi: surum $ESKI yerine $YENI. Yenilikler CHANGELOG.md dosyasinda."
  fi
  echo "===== Guncelleme bitti, koy baslatiliyor ====="
  sleep 5
}

# npm install ve secildiyse npm update.
paketler() {
  echo
  echo "Paketler kuruluyor: npm install"
  npm install || return 1
  [ "$MOD" = "tum" ] || return 0
  echo
  echo "Tum paketler guncelleniyor: npm update"
  npm update || return 1
  echo
  echo "TikTok baglanti paketinin surumu:"
  npm ls tiktok-live-connector
  return 0
}

# Klasor git ile indirilmis ama Git calismiyor.
git_yok() {
  echo
  echo "Bu klasor git ile indirilmis ama Git bulunamadi ya da calismiyor."
  echo "Terminal'de xcode-select --install komutuyla ya da https://git-scm.com adresinden Git'i kurun."
  if [ "$MOD" = "tum" ]; then
    echo
    echo "Oyun guncellenemedi ama paketler yine de guncelleniyor."
    paketler || { hata; return; }
  fi
  echo
  echo "Bir tusa basinca koy mevcut surumle baslar."
  bekle
}

# ZIP ile indirilmis klasor: scripts/zip-guncelle.js yeni ZIP'i indirip dosyalari yazar.
# data, .env ve config/local.json'a dokunmaz.
zip_guncelle() {
  echo
  echo "Bu klasor ZIP ile indirilmis. Yeni surum Git olmadan, GitHub'dan indiriliyor."
  node scripts/zip-guncelle.js || { hata; return; }
  chmod +x baslat.command 2>/dev/null
  paketler || { hata; return; }
  echo
  echo "===== Guncelleme bitti, koy baslatiliyor ====="
  sleep 5
}

hata() {
  echo
  echo "Guncelleme yapilamadi. Yukaridaki mesaja bakin."
  echo "Internet baglantinizi kontrol edin. Sorun surerse docs/KURULUM.md - Sorun giderme."
  echo "Bir tusa basinca koy mevcut surumle baslar."
  bekle
}

ana "$@"; exit
