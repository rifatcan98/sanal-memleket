# Claude Code talimatları

**Yeni oturumda önce [docs/BAGLAM.md](docs/BAGLAM.md)'yi oku.** Güncel durum, mimari özeti, veri
yapısı, overlay bölüm haritası ve teknik tuzaklar orada; depoyu baştan sona okuma, yalnızca işin
gerektirdiği dosya bölümünü aç (`grep -n` ile). Kesin kurallar [AGENTS.md](AGENTS.md)'de; ayrıntı
gerekirse [docs/MIMARI.md](docs/MIMARI.md), süreç için [CONTRIBUTING.md](CONTRIBUTING.md).

En önemlileri:

- Şans mekaniği ekleme (TikTok kuralları).
- Yönetim paneli ve API internete kapalı kalır (`src/server.js` → `isPublicPath`).
- Eski köy kayıtları bozulmaz: yeni alan → `createState` + `migrate` + test.
- Her değişiklikten sonra `npm test`; overlay'e dokunduysan `npm run test:overlay`.
- Sürüm kuralı, her güncellemede istisnasız (`main`'deki sürümden tam bir adım):
  PATCH `1.2.3` → `1.2.4` düzeltme ve küçük güncelleme · MINOR `1.2.3` → `1.3.0` yeni özellik,
  PATCH `0`'a döner · MAJOR `1.2.3` → `2.0.0` büyük güncelleme, MINOR ve PATCH `0`'a döner
  (MAJOR'dan önce kullanıcıya sor). Ayrıntı: CONTRIBUTING.md → Sürüm kuralı.
- Sürüm (`package.json` + `package-lock.json`) + `CHANGELOG.md` + ilgili belge + `docs/BAGLAM.md`
  ("Güncel durum" ve "Sürüm geçmişi") güncellenir; `tests/docs.test.js` belge-kod uyumunu dener.
  Her şey Türkçe.
- PR açmadan önce `main`'i birleştir, sürüm `main`'dekinden büyük olsun. Geçen PR otomatik birleşir.
- Görünüm belirgin değiştiyse `npm run ekran-goruntuleri` ile README görüntülerini yenile.
