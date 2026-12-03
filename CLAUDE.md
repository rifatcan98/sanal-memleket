# Claude Code talimatları

Bu projenin yapay zeka talimatları [AGENTS.md](AGENTS.md) dosyasındadır; önce onu oku.
Katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md), kodun yapısı için [docs/MIMARI.md](docs/MIMARI.md).

En önemlileri:

- Şans mekaniği ekleme (TikTok kuralları).
- Yönetim paneli ve API internete kapalı kalır (`src/server.js` → `isPublicPath`).
- Eski köy kayıtları bozulmaz: yeni alan → `createState` + `migrate` + test.
- Her değişiklikten sonra `npm test`; overlay'e dokunduysan `npm run test:overlay`.
- Sürüm (`package.json` + `package-lock.json`) + `CHANGELOG.md` + ilgili belge güncellenir;
  `tests/docs.test.js` belge-kod uyumunu dener. Her şey Türkçe.
- PR açmadan önce `main`'i birleştir, sürüm `main`'dekinden büyük olsun. Geçen PR otomatik birleşir.
- Görünüm belirgin değiştiyse `npm run ekran-goruntuleri` ile README görüntülerini yenile.
