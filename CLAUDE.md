# Claude Code talimatları

Bu projenin yapay zeka talimatları [AGENTS.md](AGENTS.md) dosyasındadır; önce onu oku.
Katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md), kodun yapısı için [docs/MIMARI.md](docs/MIMARI.md).

En önemlileri:

- Şans mekaniği ekleme (TikTok kuralları).
- Yönetim paneli ve API internete kapalı kalır (`src/server.js` → `isPublicPath`).
- Eski köy kayıtları bozulmaz: yeni alan → `createState` + `migrate` + test.
- Her değişiklikten sonra `npm test`; overlay'e dokunduysan `npm run test:overlay`.
- Sürüm + `CHANGELOG.md` + ilgili belge güncellenir. Her şey Türkçe.
