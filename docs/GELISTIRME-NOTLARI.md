# Geliştirme notları (sıradaki işler ve fikirler)

> **Durum:** Geliştirme devam ediyor (2026-12-04'te kısa bir ara verilmişti; 0.18.3'ten beri
> yeniden sürüyor). Güncel sürüm ve son işler için [BAGLAM.md](BAGLAM.md) → "Güncel durum".
> Bir fikir yapılınca buradan silinir; yeni fikir uygun başlığa eklenir.
> Hepsi proje kurallarına uygun: şans mekaniği yok, bağımlılık yok, kalabalık sınırları aynı.

## Önerilen öncelik

1. `member` ve takip / paylaşım olaylarını bağlamak (küçük iş, büyük etki)
2. 100 evden sonraki kilometre taşları
3. Panelden timelapse video
4. CI'da `main`'e göre sürüm artırma kontrolü ve performans bütçesi testi

## 1. Koddaki boşluklar

- **Yayına giren izleyici karşılanmıyor:** `src/sources/tiktok.js`'de `member` olayının adı
  tanımlı ama abone olunmuyor. Geri dönen ev sahibi ancak yorum yazınca karşılanıyor.
- **Takip ve paylaşım kullanılmıyor:** Ücretsiz etkileşimler; örneğin paylaşana evinde bayrak
  ya da ortak göreve katkı. Ücretsiz olduğu için sıralamaya elmas eklemez (kural 8).
- **100 evden sonra hedef yok:** Son kilometre taşı düğün; ızgara 44×44'e kadar büyüyebiliyor.
  150 ev (ilçe), 250 ev (yeni mahalle, ikinci meydan) gibi taşlar eklenebilir.
- **Haftalık kapanış varsayılan kapalı** (`weeklyClose.enabled: false`): Panelden tek tıkla
  "Hafta kapanışı" sahnesi (muhtar ilanı, köy adı, timelapse) konseptteki Pazar akışını görünür kılar.

## 2. Oynanış (şanssız)

- **Sadakat rozeti:** Art arda 3 / 7 / 30 yayına gelen izleyicinin evine baştan belli bir süs.
- **Köy kroniği:** Önemli olayların kaydı ("1. hafta: ilk ev Ayşe'nin"); panelde zaman
  çizelgesi, yayın özetinde de. Yeni `state` alanı → `createState` + `migrate` + test.
- **Mahalle ve sokak adları:** Her 25 evde bir mahalle; adını o dönemin en büyük destekçisi koyar.
- **Takvim olayları:** Cuma pazarı, bayram süsleri, hasat şenliği; gerçek tarihe bağlı.
- **Komşu köy kapışması** (yol haritasında): İlk adım iki köy kaydından yan yana bir kapışma kartı.

## 3. Yayıncı araçları

- **Timelapse video:** `canvas.captureStream()` + `MediaRecorder` ile panelden tek tıkla WebM;
  bağımlılık ya da derleme adımı gerekmez.
- **Yayın öncesi kontrol listesi:** TikTok bağlantısı, OBS kaynak boyutu, ses ve son yedek
  zamanı panelde tek kartta.

## 4. Kod ve test

- **`overlay/app.js` (~4470 satır) bölünebilir:** Derleme adımı olmadan zemin, binalar,
  köylüler, efektler, HUD dosyalarına; yalnızca yeniden düzenleme yapan ayrı bir PR olarak.
- **Performans bütçesi testi:** 0.12 / 0.18.1 / 0.18.2'de elle yapılan kare süresi ölçümü
  CI'da eşikli bir teste dönüştürülebilir.
- **Görsel regresyon testi:** Sabit saat / mevsim / örnek köyle çekilen görüntü referansla
  piksel karşılaştırılır (0.18.2'deki yöntem).
- **Sunucu güvenlik testi:** Uzaktan yalnızca `/`, `/overlay/…`, `/events` açık kuralı her uç
  için tek tek denenebilir.

## 5. Süreç

- **Sürüm artırma kontrolü CI'da:** Sürüm `main`'dekinden büyük değilse PR kırmızı olsun;
  otomatik birleştirme açık olduğu için önemli.
- **Görsel PR'larda ekran görüntüsü** şartı ya da insan incelemesi.

## 6. Henüz doğrulanmayanlar

- `baslat.bat` güncelleme menüsü (0.18.6) gerçek Windows'ta denenmedi; yalnızca metin olarak test ediliyor.
- `baslat.command` (0.22.0) gerçek bir Mac'te denenmedi; Linux'ta bash ile sahte `npm` / `open` kullanılarak çalıştırılıyor. `osacompile` ile uygulama simgesi ve Gatekeeper uyarısı Mac'te denenmeli.
- TikTok bağlantısı gerçek canlı yayında denenmedi (README → Yol haritası).
