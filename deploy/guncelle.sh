#!/usr/bin/env bash
# Raspberry Pi'de Sanal Memleket'i günceller: kodu indirir, paketleri kurar, servisi yeniden başlatır.
# Kullanım (proje klasöründe): ./deploy/guncelle.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "[güncelle] Kod indiriliyor…"
git pull --ff-only

echo "[güncelle] Paketler kuruluyor (Pi 2'de birkaç dakika sürebilir)…"
npm install --omit=dev --no-audit --no-fund

echo "[güncelle] Sunucu yeniden başlatılıyor (köy kaydedilir)…"
sudo systemctl restart sanal-memleket

sleep 3
systemctl --no-pager --lines=5 status sanal-memleket || true
echo "[güncelle] Tamam. Sürüm: $(node -p "require('./package.json').version")"
