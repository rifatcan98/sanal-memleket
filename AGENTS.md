# Yapay zeka asistanları için talimatlar

Bu dosya kod asistanları (Codex, Cursor, Copilot, Claude Code vb.) içindir. Ayrıntılar
[CONTRIBUTING.md](CONTRIBUTING.md)'de; burada kısa ve kesin kurallar var.

**Yeni oturuma [docs/BAGLAM.md](docs/BAGLAM.md) ile başla.** Güncel durum, mimari özeti, köy
kaydının yapısı, overlay bölüm haritası ve öğrenilmiş tuzaklar orada. Depoyu baştan sona okuma:
büyük dosyalarda (`overlay/app.js` ~4500, `admin/admin.js` ~1200 satır) `grep -n` ile ilgili
fonksiyonu bulup yalnızca o aralığı oku; `CHANGELOG.md`'nin yalnızca en üstüne bak.

## Proje

TikTok LIVE için kalıcı bir köy oyunu. İzleyicilerin yorum, beğeni ve hediyeleri köyü kurar.
Node.js sunucusu (bağımlılıksız) + tarayıcıda çalışan canvas overlay + yönetim paneli.
Yayıncı teknik biri değil; Windows ve macOS'ta çalıştırıyor. Bütün metinler Türkçe.

## Değiştirmeden önce oku

| Ne değiştireceksin | Önce oku |
| --- | --- |
| Her iş | `docs/BAGLAM.md` (işe göre okuma tablosu orada) |
| Oyun kuralları, hediyeler, komutlar | `src/village.js`, `docs/MIMARI.md` → Oyun kuralları |
| Sunucu, API, güvenlik | `src/server.js`, `tests/server.test.js` |
| Overlay görünümü | `docs/MIMARI.md` → Overlay, `overlay/app.js`'in baş kısmı |
| Yönetim paneli | `admin/admin.js`, `admin/index.html` |
| TikTok bağlantısı | `src/sources/tiktok.js`, `tests/tiktok.test.js` |

## Komutlar

```bash
npm install
npm test              # her değişiklikten sonra çalıştır
npm run test:overlay  # overlay'e dokunduysan çalıştır (Playwright yoksa atlanır; CI'da atlanmaz)
npm run dev           # geliştirme sunucusu: http://127.0.0.1:3000/admin/
npm run ekran-goruntuleri  # README görüntülerini yeniden üretir (görünüm değişince)
```

PR'larda GitHub Actions ikisini de çalışır; geçen PR **otomatik birleştirilir**. Yarım işi
taslak (draft) PR olarak aç.

Geliştirirken gerçek köyü bozma: `DATA_FILE=data/gelistirme.json npm run dev`.

## Kesin kurallar

1. **Şans mekaniği ekleme.** Çark, çekiliş, kasa, rastgele ödül yok. TikTok kuralları yasaklıyor.
2. **Panel ve API'yi internete açma.** Uzak isteklere yalnızca `/`, `/overlay/…`, `/events` açık
   (`isRemote`, `isPublicPath`). Yeni uçlar varsayılan olarak kapalı kalır; testi güncelle.
3. **Kayıt uyumunu bozma.** Yeni `state` alanı → `createState` varsayılanı + `migrate` satırı + test.
4. **`src/village.js` saf kalır:** ağ, dosya, zamanlayıcı yok; durumu değiştirir, olay listesi döndürür.
5. **Güvenli alan:** overlay sahnesi 1080×1920; önemli içerik y = 200–1300 arasında.
6. **Kalabalık sınırlarını artırma:** `MAX_NAMES = 5`, `MAX_BUBBLES = 2` bilinçli seçildi.
7. **Bağımlılık ekleme, derleme adımı ekleme.** Görseller ve sesler kodla üretiliyor.
8. **Ücretsiz ev / yayıncı işlemleri** haftalık sıralamaya ve muhtarlığa elmas eklemez.
9. **Gizli bilgi yazma:** `.env`, `data/`, `config/local.json` git'e girmez; `TIKTOK_SESSION_ID` asla.
10. **Türkçe yaz:** arayüz metni, yorumlar, belgeler, commit mesajları.
11. **Sürüm kuralı, her güncellemede istisnasız** (`main`'deki sürümden tam bir adım):
    - PATCH `1.2.3` → `1.2.4`: düzeltmeler ve küçük güncellemeler.
    - MINOR `1.2.3` → `1.3.0`: orta boy güncellemeler (yeni özellikler); PATCH `0`'a döner.
    - MAJOR `1.2.3` → `2.0.0`: büyük güncellemeler; MINOR ve PATCH `0`'a döner. Önce kullanıcıya sor.

    Ayrıntı: CONTRIBUTING.md → Sürüm kuralı. `tests/docs.test.js` CHANGELOG'daki sırayı denetler.

## Bir değişikliği bitirmeden önce

- [ ] `npm test` geçiyor; overlay'e dokunduysan `npm run test:overlay` da.
- [ ] Yeni kural ya da uç için test eklendi.
- [ ] `package.json` ve `package-lock.json` sürümü **sürüm kuralına** göre artırıldı,
      `CHANGELOG.md`'nin en üstüne yazıldı.
- [ ] `docs/BAGLAM.md` güncellendi: "Güncel durum" (sürüm, son işler), "Sürüm geçmişi" satırı;
      yeni bir tuzak öğrenildiyse "Teknik tuzaklar", veri yapısı değiştiyse "Veri modeli".
- [ ] Biten fikir `docs/GELISTIRME-NOTLARI.md`'den silindi, yeni fikir eklendi.
- [ ] `main` dala birleştirildi; sürüm `main`'dekinden büyük (aynı anda açık PR'lar çakışmasın).
- [ ] Davranış değiştiyse README / `docs/KURULUM.md` / `docs/MIMARI.md` güncellendi. Yeni görsel
      özellik README'nin "Görünüm" bölümüne, yeni uç / olay / adres parametresi `docs/MIMARI.md`'ye.
- [ ] Bir fonksiyonu sildin ya da adını değiştirdinse belgelerde arandı (`tests/docs.test.js` yakalar).
- [ ] Görünüm belirgin değiştiyse `npm run ekran-goruntuleri` ile README görüntüleri yenilendi.
- [ ] Windows komutları da düşünüldü (`npm.cmd`, PowerShell).

## Sık yapılan işler

- **Yeni bina:** `BUILDING_INFO` (`src/village.js`) + `EMOJI`/`LABEL` + bir `drawX` fonksiyonu ve
  `DRAW` tablosu (`overlay/app.js`) + `config/default.json`'da bir kademeye ekle. Ayrıntı: `docs/MIMARI.md`.
- **Yeni sohbet komutu:** `handleChat` içinde ayrıştır, olay döndür; `overlay/app.js` → `handle()`
  ve `admin/admin.js` → `logEvent()` içinde karşıla; README'deki "Nasıl oynanır?" tablosuna ekle.
- **Yeni panel ayarı (görünüm):** `defaultView` + `setView` doğrulaması + `migrate` +
  overlay'de `view()` ile oku + panelde `renderView`/`bindView`.
