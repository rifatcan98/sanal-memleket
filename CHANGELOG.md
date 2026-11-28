# Değişiklik günlüğü

## 0.4.0 — 2026-11-28

- Ayrıntılı belgeler: [Kurulum ve kullanım kılavuzu](docs/KURULUM.md),
  [Nasıl çalışır?](docs/MIMARI.md), bu değişiklik günlüğü.
- `baslat.bat`: Windows'ta çift tıklayınca paketleri kurar, `.env` oluşturur, sunucuyu
  başlatır ve yönetim panelini açar.

## 0.3.0 — 2026-11-27 · Yönetim ve test paneli

- Test izleyicileri: ekleme, rastgele Türkçe isim üretme, arama, ↑/↓ ile seçme; köydeki
  köylüler ve haftalık elmasları listede görünür.
- Seçili izleyici adına istenen yorumu yazdırma, hazır yorumlar, beğeni, TikTok hediye
  listesi, seri (combo) hediye, özel elmas değeri. Her hediyenin köyde ne yapacağı butonda yazar.
- Test için muhtar atama ve `!isim` komutu yazdırma (`POST /api/muhtar/set`).
- Panelin ortasında canlı telefon önizlemesi.
- Otomatik yayın simülasyonu (yorum, beğeni, hediye, yeni izleyici sıklığı).
- Hazır senaryolar: 10 kişi katılsın, sohbet dalgası, gül yağmuru, büyük hediye yağmuru,
  sonraki hedefe / düğüne kadar doldur, hasat getir.
- Filtrelenebilir olay günlüğü, köy kaydını indirme (`GET /api/export`), `GET /api/config`.

## 0.2.1 — 2026-11-27 · İsimlerin üst üste binmesi düzeltildi

- İsimler ve konuşma balonları çakışma kontrolüyle yerleştiriliyor; yeri doluysa kaydırılıp
  ince bir çizgiyle sahibine bağlanıyor, yer yoksa önemi düşük olan gizleniyor.
- Ev sahibi tanıtımı: her 6 saniyede bir sıradaki bina öne çıkıp sahibinin adı gösteriliyor.
- Aynı kişinin adı ekranda yalnızca bir kez görünüyor; en fazla 4 konuşma balonu.

## 0.2.0 — 2026-11-27 · Telefonda izlenmeye göre tasarım

- Overlay sabit 1080×1920 (9:16) sahne olarak çiziliyor ve pencereye sığdırılıyor;
  masaüstünde telefon önizlemesi gibi görünüyor.
- TikTok'un kapattığı üst ve alt alanlar boş bırakıldı; `?guides=1` bu alanları gösterir.
- Yazılar telefonda okunacak boyuta büyütüldü; köylü adları yalnızca son bir dakikada
  etkileşenlerde görünüyor, yorumlar konuşma balonu olarak çıkıyor.
- Yeni köyler 18×18 ızgarayla başlıyor; altta beğeniyle büyüyen başak tarlası.
- README'ye Windows PowerShell (`npm.cmd`) notu.

## 0.1.0 — 2026-11-27 · İlk sürüm

- Kalıcı köy: yorum → köylü, beğeni → ekin ve hasat, hediye → elmas değerine göre süs, ev
  veya büyük bina. Köy `data/koy.json`'a kaydediliyor, her gün yedekleniyor.
- Küçük hediyeler ızgarada yer kaplamıyor; köy dolunca kendiliğinden büyüyor.
- Haftanın muhtarı ve `!isim` komutu; 25 / 50 / 100 ev hedefleri; 100 evde köy düğünü ve
  halay animasyonu.
- İsteğe bağlı TikTok LIVE bağlantısı (`tiktok-live-connector` 1.x / 2.x), yeniden bağlanma.
- Bağımlılıksız Node.js sunucusu, SSE ile canlı overlay, yerel güvenlik kontrolleri.
- Testler (`npm test`).
