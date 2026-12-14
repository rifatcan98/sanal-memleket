# Geliştirme bağlamı (yeni oturum için başlangıç belgesi)

> **Amaç:** Her yeni özellik ya da yama yeni bir sohbetle (yapay zeka oturumuyla) başlıyor.
> Depoyu baştan sona okumak yerine **önce bu belgeyi** oku; sonra yalnızca işin gerektirdiği
> dosyanın ilgili bölümünü aç. Ayrıntı gerekirse [MIMARI.md](MIMARI.md)'ye git.
>
> **Bu belge her PR'da güncellenir:** "Güncel durum" bölümündeki sürüm (`tests/docs.test.js`
> denetler), "Sürüm geçmişi" tablosuna bir satır, öğrenilen yeni bir tuzak varsa "Teknik tuzaklar".

## Güncel durum

- **Güncel sürüm:** 0.22.2 (2026-12-14)
- **Son işler:** 0.22.2 denetimde bulunan 32 sorunun düzeltmesi (TikTok eski olaylar, yedekten açılış,
  yayın sayacının kendiliğinden sıfırlanması, panel onay kutuları, overlay yerleşimi, başlatıcılar) ·
  0.22.1 Mac Gatekeeper uyarısı (ZIP karantinası) çözümü belgelendi ·
  0.22.0 Mac için çift tıklanan `baslat.command` ve Masaüstü uygulama simgesi ·
  0.21.0 TikTok 2.x kullanıcı adı (`displayId`) düzeltmesi, komut ipuçları ve tabelası ·
  0.20.1 dik tablette sahne ekranı doldurur, yatayda "dik çevirin" uyarısı ·
  0.20.0 ZIP ile indirilen klasörü Git olmadan güncelleme ·
  0.19.0 `baslat.bat`'tan TikTok adı, iPad / tablet için tünel ve panelde karekod ·
  0.18.8 sürüm kuralı (PATCH / MINOR / MAJOR) ve testi · 0.18.7 bu belge ve oturum düzeni · 0.18.6 `baslat.bat` güncelleme menüsü ·
  0.18.5 iPad'den ekran paylaşımıyla yayın · 0.18.4 TikTok paketi 2.6.0 · 0.18.3 panel ve HUD
  arayüz yenilemesi.
- **Geliştirme:** Devam ediyor. Sıradaki iş adayları: [GELISTIRME-NOTLARI.md](GELISTIRME-NOTLARI.md).
- **Bilinen açıklar:** `baslat.bat` gerçek Windows'ta henüz denenmedi; `baslat.command` gerçek Mac'te ZIP'ten
  indirilince Gatekeeper'a takıldı (0.22.1'de belgelendi), menünün kendisi Mac'te henüz denenmedi; TikTok bağlantısı gerçek
  canlı yayında henüz denenmedi (README → Yol haritası).

## Oturum düzeni (token tasarrufu)

1. Bu belgeyi oku. Kesin kurallar için [AGENTS.md](../AGENTS.md) (kısa) yeterli; CONTRIBUTING'i
   ancak süreç sorusu varsa aç.
2. İşe göre yalnızca aşağıdaki tabloda yazanı oku. `overlay/app.js` (~4470 satır) ve
   `admin/admin.js` (~1200 satır) **baştan sona okunmaz**: `grep -n` ile fonksiyonu bul, o
   aralığı oku. Overlay'in bölüm başlıklarını görmek için: `grep -n '// ---------- ' overlay/app.js`.
3. `CHANGELOG.md` uzundur (400+ satır); yalnızca en üstteki sürüm başlığına bak
   (`head -20 CHANGELOG.md`). Geçmiş için aşağıdaki özet tablo yeter.
4. Dalı `main`'den güncelle (`git fetch origin main` → birleştir), işi yap, `npm test`.
5. Bitirirken: sürüm + CHANGELOG + ilgili belge + **bu belgenin** "Güncel durum" ve "Sürüm
   geçmişi" bölümleri (aşağıda *Bitirme listesi*).

| İş | Oku | Dokunulacak yerler |
| --- | --- | --- |
| Oyun kuralı, hediye, komut | Bu belge → Veri modeli; `src/village.js` ilgili fonksiyon | `src/village.js`, `tests/village.test.js`, README "Nasıl oynanır?" |
| Yeni `state` alanı | Bu belge → Veri modeli | `createState` + `migrate` + test |
| Yeni bina türü | MIMARI → "Sık yapılacak değişiklikler" | `BUILDING_INFO`, overlay `EMOJI`/`LABEL`/`DRAW`(/`BIG`/`SHADOW`), `config/default.json` |
| Overlay görünümü | MIMARI → Overlay; aşağıdaki bölüm haritası | `overlay/app.js`, `overlay/style.css`, `npm run test:overlay` |
| Yönetim paneli | `admin/admin.js` içinde ilgili fonksiyon (grep) | `admin/admin.js`, `admin/index.html`, `admin/style.css` |
| Sunucu ucu, güvenlik | `src/server.js` → `routes`, `isPublicPath`; `tests/server.test.js` | MIMARI → API tablosu (test denetler) |
| TikTok bağlantısı | `src/sources/tiktok.js` (~190 satır), `tests/tiktok.test.js` | |
| Kayıt / yedek | `src/store.js` (~115 satır), `tests/store.test.js` | |
| Kurulum, Windows / Mac başlatıcı | `docs/KURULUM.md` ilgili bölüm, `baslat.bat`, `baslat.command`, `tests/baslat.test.js`, `tests/baslat-command.test.js` | `scripts/tiktok-hesap.js` (kullanıcı adı → `.env`), `scripts/zip-guncelle.js` (Git'siz güncelleme) |
| iPad / tablet tüneli | `src/tunnel.js`, `tests/tunnel.test.js` | panel kartı `refreshTunnel`, `admin/qr.js` |

## Mimari tek bakışta

Bağımlılıksız Node.js (>= 22.9) sunucusu + derleme adımsız düz HTML/CSS/JS overlay ve panel.
Tek isteğe bağlı paket `tiktok-live-connector` (2.x).

```
TikTok LIVE ─► src/sources/tiktok.js (olayları tek biçime çevirir)
Panel (admin/) ─► POST /api/... ─► src/server.js ─┐
                                                   ▼
                     src/game.js (Game sınıfı) ─► src/village.js (saf kurallar → olay listesi)
                          │  emit(events)
                          ├─► store.scheduleSave()  → data/koy.json (atomik, günlük yedek)
                          └─► broadcast({events, snapshot, seq}) → GET /events (SSE)
                                                             └─ yedek: GET /overlay/poll?since=
                                                   ▼
                     overlay/app.js: apply() → snap; renderHud(); syncWalkers(); handle(e)
                                     requestAnimationFrame → frame() → drawWorld()
```

- **Her şey aynı akıştan geçer:** kural fonksiyonu durumu değiştirir ve
  `[{ type: '...', ... }]` döndürür → `Game.emit` kaydı zamanlar ve `{ events, snapshot }`
  yayınlar. Overlay ve panel aynı SSE akışını dinler.
- `src/game.js`: saniyede bir `tick` (düğün bitişi), dakikada bir `pruneVillagers` +
  `autoCloseWeek`. Kapanışta `saveNow`.
- `src/server.js`: `routes` nesnesi `'POST /api/...'` anahtarlıdır; GET'ler `handle` içinde
  `key === 'GET /...'` diye yazılır. Uzak istek (`isRemote`) yalnızca `isPublicPath` ile geçer.
  POST: `Content-Type: application/json` zorunlu, yabancı `Origin` reddedilir, gövde 64 KB
  (kartpostal 7 MB). Son 200 mesaj `history`'de `seq` ile tutulur.
- Ayarlar: `loadConfig` = `config/default.json` + `config/local.json` (yalnızca **üst düzey
  anahtar** birleşir; iç listeler tam yazılmalı). Ortam: `.env` (`TIKTOK_USERNAME`,
  `TIKTOK_SESSION_ID`, `HOST`, `PORT`, `DATA_FILE`, `TUNNEL`).

## Veri modeli

### `state` (data/koy.json) — `createState`

| Alan | İçerik |
| --- | --- |
| `version`, `name`, `createdAt` | Şema sürümü (`STATE_VERSION` = 1), köy adı |
| `grid` | `{ width, height }` (18×18'den 44×44'e kadar büyür) |
| `villagers` | `uid → { uid, nick, joinedAt, lastSeen }` (20 dk görünmeyen ekrandan çıkar, binası kalır) |
| `buildings[]` | `{ id, type, level, x, y, owner, ownerNick, giftName, createdAt }` (+ isteğe bağlı çatı rengi) |
| `decor[]` | `{ id, type, fx, fy, owner, ownerNick, giftName, createdAt }` — oransal konum, en fazla `maxDecor` |
| `decorCounter`, `tierCounters` | Süs ve kademe içi bina sırası (sabit dönüş; şans yok) |
| `likes` | `{ total, carry, cropSteps, harvests }` |
| `week` | `{ number, startedAt, supporters: uid → { nick, diamonds } }` |
| `muhtar`, `muhtarHistory` | Haftanın en büyük destekçisi |
| `milestonesReached[]` | Ulaşılan kilometre taşı id'leri |
| `dugun` | `{ active, endsAt, count }` |
| `totals` | `{ gifts, diamonds, comments }` |
| `view` | `defaultView`: saat modu, gece karanlığı, `effects`, `season`, `weather`, `sound` |
| `goal` | Haftalık ortak görev `{ likes, completed, doneWeek }` |
| `session` | Yayın sayaçları (`newSession`): yorum, beğeni, hediye, bina, destekçi, `welcomed`, `roomId` (TikTok odası), `lastAt` (son etkinlik; 12 saat ara → `autoSession` yeni yayın) |
| `profiles` | `uid → { gender: 'e'\|'k', model: 1–6 }` (köylü ekrandan çıksa da kalır) |
| `lastAutoClose` | `createState`'te yok; `Game.closeWeek` yazar |

**Yeni alan eklerken:** `createState`'e varsayılan + `migrate`'e iç içe nesneyi tamamlayan satır
(`migrate` üst düzeyi `{...fresh, ...saved}` ile birleştirir; iç içe nesneleri tek tek birleştirir)
+ eski kaydın açıldığını deneyen test. İç içe yeni nesne eklersen `migrate`'e de yaz, yoksa eski
kayıtta eksik kalır.

### `snapshot` (overlay ve panelin gördüğü)

`name, grid, buildings, decor, villagers (aktif, profil eklenmiş), crop, harvests, muhtar, week,
leaderboard (5), nextMilestone, dugun, view, goal, houses, counts`. Overlay'de `snap` adıyla durur.
Snapshot'a alan eklersen `tests/village.test.js` ve overlay'deki kullanımı düşün.

### Ayarlar (`config/default.json`)

`village` (ızgara, büyüme, `maxDecor`, köylü zaman aşımı) · `chat` (komut listeleri: `!isim`,
`!evim`, `!kadın`/`!kız`, `!erkek`/`!adam`, `!ben`/`!neredeyim`, `!çatı`; `joinKeywords`) ·
`likes` (50 beğeni = 1 ekin adımı, 20 adım = hasat) · `gifts.tiers` (kucuk 1+ elmas süs,
orta 10+ ev vb., buyuk 100+ meydan/köprü/düğün salonu; `uniqueBuildings`) · `milestones`
(1/25/50/100 ev; 100'de düğün) · `dugun.durationSeconds` · `weeklyClose` (varsayılan kapalı) ·
`houses` (`maxLevel` 3) · `weeklyGoal` (20 000 beğeni → değirmen/okul/hamam).

### Oyun kuralları özeti (`src/village.js`)

- **Yorum** (`handleChat`): köylü katılır (`villager_join`), `say` balonu; komutlar sırayla:
  görünüm (`setLook`), çatı (`setRoofColor`), `!ben` (`find`), `!evim` (`home`/`home_none`),
  muhtarın `!isim` (`rename`). Önceki yayından binası olan ilk kez yazınca `welcome_back`.
  Komutlar `normalizeCommand` ile karşılaştırılır (Türkçe harfler sadeleşir: `!çatı` = `!cati`).
- **Beğeni** (`handleLike`): ekin/hasat + haftalık ortak görev (`advanceGoal` → `goal_complete`).
- **Hediye** (`handleGift`): elmas → `pickTier`. Süs kademesi `addDecor`. Orta kademe ve evi
  varsa en düşük evi büyütür (`upgrade`). Yoksa `pickBuilding` + `placeTile` (spiral boş kare,
  gerekirse `growGrid` → `grow`, sınırda `grid_full`) → `building` + `checkMilestones`.
- **Yayıncı işlemleri** (`giveHouse`, `giveBuilding`): ücretsiz, `free: true`; **haftalık sıralamaya
  ve muhtarlığa elmas eklemez.**
- **Hafta** (`closeWeek`): muhtar seçilir, destekçiler ve ortak görev sıfırlanır.

## Overlay bölüm haritası (`overlay/app.js`)

Tek IIFE. Satırlar yaklaşıktır; güncelini `grep -n '// ---------- ' overlay/app.js` verir.

| ~Satır | Bölüm | Önemli adlar |
| --- | --- | --- |
| 1–115 | Başlık açıklaması (adres parametreleri), sabitler, tablolar | `MAX_NAMES`, `EMOJI`, `LABEL`, `BIG`, `paint`, `live` |
| 115 | yardımcılar | `hash`, `poly` |
| 163 | gece-gündüz | `updateSky`, `clockHours`, `tint` |
| 243 | mevsimler | `PALETTES`, `pal` |
| 332 | sahne ve yerleşim | `fitStage`, `computeView`, `computeLayout`, `iso` |
| 444 | çizim temelleri | `pt`, `box`, `gable`, `pyramid`, `outline`, `glow` |
| 642 | zemin (önbellekli) | `renderGround`, `drawIslandSide`, yollar, kış tümsekleri |
| 942 | canlı katmanlar | `drawField` (`FIELD_STEPS`), bulut gölgeleri, ateş böcekleri |
| 1106 | binalar | `SHADOW`, `drawHouse`, `drawFountain`, `drawBakery` … |
| 2016 | bina önbelleği | `drawBuildingCached`, `renderSprite`, `NO_CACHE`, `SPRITE_BUDGET`, `DRAW` |
| 2092 | süslemeler | |
| 2193 | köylüler | `syncWalkers`, `applyLook`, `pickDestination`, `drawVillager`, `drawArms` |
| 2650 | hayvanlar (yalnızca görsel) | `updateAnimals`, `drawAnimal`, `ANIMAL_ORDER` |
| 2779 | mevsim öğeleri | kelebek, yaprak, kardan adam, ayak izi |
| 2890 | düğün | `drawDugunFloor`, `drawBunting`, `drawMusicians` |
| 3030 | yazılar | `placeOverlays` (isim/balon yerleşimi) |
| 3302 | kamera | `requestHome`, `updateCamera`, `applyCam` |
| 3384 | hava | `drawWeather` |
| 3441 | kare çizimi | `drawWorld`, `frame` |
| 3795 | ses | `Sound` (Web Audio, dosya yok) |
| 3950 | yayın sonu özeti | `showSummary` |
| 4009 | başlık, bildirimler | `renderHud`, `handle` (olay → bildirim/ses/kamera), `apply`, `connect`, `poll` |

Panel (`admin/admin.js`): `post`, `logEvent` (olay günlüğü), `renderState`, `runScenario` (hazır
senaryolar), `toggleSim` (otomatik yayın simülasyonu), `renderView`/`bindView` (görünüm ayarları),
`refreshTikTok`, `refreshTunnel` (iPad tünel kartı ve karekod), kartpostal/timelapse (`capturePostcard`, `saveTimelapseFrame`), `bindPanelMode`
(Canlı Yayın / Test & Simülasyon / Tümü), `init`.

## Teknik tuzaklar (öğrenilmiş dersler)

- **Bina önbelleği:** hareketli parça `live(() => { ... })` içine yazılmazsa önbellekte donar.
  Çizim yeni bir duruma bağlanırsa önbellek anahtarına ekle (MIMARI → İzometrik çizim).
- **Renkler `tint(hex)`'ten geçer** (gece, akşam, yağmur). Gece yanan ışıklar `glow` ile ham renk.
  Yeni renk: `poly(pts, '#rrggbb')`.
- **Önbelleği her olayda bozma:** 0.18.1'de ekin oranı her beğenide önbellek anahtarını değiştirip
  tarlayı her olayda baştan çizdiriyordu → `FIELD_STEPS` ile yuvarlama. Sık değişen bir değeri
  anahtara koyarken kademelendir.
- **Ev pencere ışıkları** (`hash(b.id)` bitleri) `drawHouse` ile `groundLights`'ta aynı olmalı.
- **iPad / telefon:** `innerWidth` büyük sahne yüzünden yanlış; `fitStage` `clientWidth` kullanır.
- **Sahne genişliği değişkendir:** `STAGE_W` OBS'te 1080, dik tablette en fazla `STAGE_W_MAX`'a
  uzar. Ekranın tamamına yayılan şeyler (zemin, tarla, hava) `STAGE_W`'yi; yerleşim, kartpostal
  ve okunması gereken içerik `SAFE_W`'yi (ortadaki 1080 sütun) kullanır. HTML öğeleri CSS
  `--yan` ile ortalanır. Genişliğe bağlı önbellek anahtarına `STAGE_W` eklenir (tarla gibi).
- **Güvenlik:** `isRemote` önce soket adresine bakar (`isLoopback`); `Host` başlığına güvenme.
  Yeni uç varsayılan kapalı; `tests/server.test.js` uzaktan erişimi dener.
- **Yayın sayacı:** `Game.activity` her yorum / beğeni / hediyeden önce `autoSession` + `markSession`
  çağırır; TikTok bağlanınca `Game.liveRoom(roomId)`. Panelde "Yeni Yayın Başlat" yine elle çalışır.
- **Kayıt yükleme:** `migrate` bozuk alanları onarır ama yine de hata çıkarsa `Store.load` en yeni
  sağlam yedeğe düşer. Yedek adı kayıt dosyasının adından gelir (`backupPrefix`).
- **SSE:** `broadcast` `writableLength` 1 MB'ı geçen istemciyi kapatır (`MAX_SSE_BUFFER`), en çok
  `MAX_SSE_CLIENTS`; overlay kaçırdığını `/overlay/poll`'dan alır.
- **Panelde `alert` / `confirm` / `prompt` yok:** OBS'nin panel tarayıcısı engeller; `ask()` kullan.
- **Windows kayıt kilidi:** `Store.replaceFile` `EPERM`/`EACCES`/`EBUSY`'de tekrar dener, sonra
  kopyalar. Kayıt hatası sunucuyu düşürmez.
- **Türkçe harfler:** komut karşılaştırmasında `normalizeCommand` (`toLocaleLowerCase('tr')`);
  `İ` → `i̇` birleşik nokta temizlenir.
- **`baslat.bat`:** CRLF ve yalnızca ASCII, `if (...)` blokları içinde kaçırılmamış `)` olmaz,
  güncelleme dosyanın geçici kopyasından çalışır (çalışan .bat değişince CMD bozulur);
  `tests/baslat.test.js` metin olarak denetler. `baslat.bat`'ın menüsü değişirse `baslat.command`'a da işle.
- **`baslat.command` (Mac):** LF, git'te 755 (`git update-index --chmod=+x`), macOS bash 3.2
  (bash 4 özelliği yok). Bütün kod `ana()` içinde, son satır `ana "$@"; exit` (güncelleme dosyayı
  değiştirince bash bozulmasın). Homebrew yolları PATH'in **sonuna** eklenir. ZIP güncellemesi
  çalıştırılabilir izni ZIP'teki Unix izninden alır (`executable`).
  İmzasız olduğu için ZIP'ten inen kopyayı Gatekeeper engeller; çözüm belgede (Yine de Aç /
  `xattr -dr com.apple.quarantine`), betik açılınca klasörün karantina işaretini kendisi kaldırır.
- **Tünel:** cloudflared'ın adresi çıktısında (stderr) yazar; `parseTunnelUrl` `api.trycloudflare.com`'u
  atlar. winget kurulumundan sonra açık pencerede PATH yenilenmez → `findCloudflared` Program Files'a da bakar.
  Hızlı tünel adresi her açılışta değişir; iPad'deki ana ekran simgesi eski adresi açar.
- **TikTok olay biçimi:** `tiktok-live-connector` 2.x, `tiktok-live-proto` v3 tiplerini gönderir:
  kullanıcı adı `user.displayId` (`uniqueId` yok), yorum `content`, hediye `gift.type` /
  `gift.diamondCount` / `gift.name`. Kimlik boş gelirse köye hiçbir şey yansımaz; testleri paketin
  gerçek tip tanımına (`node_modules/tiktok-live-proto/dist/node/v3.d.ts`) göre yaz.
- **Belge testi** (`tests/docs.test.js`): MIMARI, AGENTS, CONTRIBUTING, README ve bu belgede
  ters tırnak içinde geçen kod adı (camelCase, alt çizgili, BÜYÜK_HARF) kodda bulunmalı. Her uç,
  olay, adres parametresi ve test dosyası MIMARI'de yazmalı. Sürüm `package.json`,
  `package-lock.json` (iki yer), CHANGELOG başı ve bu belgenin "Güncel sürüm" satırında aynı olmalı;
  CHANGELOG'daki ardışık sürümler PATCH / MINOR / MAJOR adımından biri olmalı (atlama yok).
- **Overlay testi** yerelde Playwright yoksa atlanır; bu bulut ortamında Playwright kurulu,
  `npm run test:overlay` doğrudan çalışır. CI'da (`CI=true`) atlanmaz.
- **Rastgelelik:** görsel rastgelelik (yürüyüş) serbest; oyun sonucunu etkileyen her seçim
  sabit sıra ya da `hash`/`seeded` ile belirlenir.
- **ZIP ile kurulan kullanıcılar:** Klasörde `.git` olmayabilir; `baslat.bat` güncellemesi o zaman
  `scripts/zip-guncelle.js`'e gider. Bu yol yalnızca dosya yazar, silmez: kaldırılan ya da adı
  değişen bir dosya eski kopyada durur; koddan `require` edilmediği sürece zararsızdır.

## Bitirme listesi

1. `npm test` (overlay'e dokunduysan `npm run test:overlay`).
2. Sürüm: `package.json` + `package-lock.json` (iki `version`), `main`'deki sürümden **tam bir
   adım**, istisnasız: PATCH `1.2.3` → `1.2.4` (düzeltme, küçük güncelleme) · MINOR `1.2.3` →
   `1.3.0` (yeni özellik; PATCH `0`'a döner) · MAJOR `1.2.3` → `2.0.0` (büyük güncelleme; MINOR ve
   PATCH `0`'a döner; önce kullanıcıya sor). Test CHANGELOG sırasını denetler.
3. `CHANGELOG.md` en üste, yayıncının anlayacağı dille.
4. Bu belge: "Güncel durum" (sürüm, son işler) + "Sürüm geçmişi" satırı (+ yeni tuzak).
5. Davranış değiştiyse README / KURULUM / MIMARI; biten fikir GELISTIRME-NOTLARI'ndan silinir.
6. Görünüm belirgin değiştiyse `npm run ekran-goruntuleri`.
7. Commit mesajı Türkçe. PR açılırsa geçen PR **otomatik birleşir**; yarım iş taslak açılır.

## Sürüm geçmişi (özet)

Ayrıntı [CHANGELOG.md](../CHANGELOG.md)'de; burada hangi özelliğin ne zaman geldiği tek satırda.

| Sürüm | Ne geldi |
| --- | --- |
| 0.1–0.2 | İlk sürüm: yorum/beğeni/hediye → köy; telefonda izlenmeye göre 1080×1920 sahne; isim çakışması |
| 0.3–0.5 | Yönetim ve test paneli, simülatör; izometrik modern görünüm |
| 0.6–0.7 | Panelden gece-gündüz; ev seviyeleri, `!evim`, mevsimler, ses, yayın sonu özeti |
| 0.8.x | Yayıncı hediyesi, köylü modelleri (`!kadın`/`!erkek`), kalabalık sınırları, tünel (INTERNET.md), kayıt düzeltmeleri |
| 0.9–0.10 | TikTok durum göstergesi, `welcome_back`, `!çatı`, kartpostal/timelapse; panelden istenen yapıyı yaptırma, `/overlay/poll` yedeği |
| 0.11–0.12 | Okunur sıcak görünüm; bina ve tarla önbelleği (akıcılık) |
| 0.13–0.15 | Güneşe göre gölgeler, gece ışıkları, ada kenarı; zemin, su, yağmur, kış; ev süsleri, kiremit, inşaat iskelesi |
| 0.16 | GitHub PR kontrolleri ve otomatik birleştirme |
| 0.17.x | Hayvanlar, mevsim ayrıntıları, düğün bayrakları, canlı HUD, kamera nefesi; CI'da overlay testi |
| 0.18.0 | Belge uyum testi, ekran görüntüsü betiği |
| 0.18.1–0.18.2 | Beğeni yağarken tarla takılması düzeltmeleri |
| 0.18.3 | "Anadolu Yayın Masası" panel ve "Köy Tabelası" HUD tasarımı, panel çalışma modu |
| 0.18.4 | `tiktok-live-connector` 2.6.0 |
| 0.18.5 | iPad / telefondan ekran paylaşımıyla yayın, `HOST=0.0.0.0`, `Host` uydurmaya karşı koruma |
| 0.18.6 | `baslat.bat` güncelleme menüsü |
| 0.18.7 | Bu belge (`docs/BAGLAM.md`) ve yeni oturum düzeni; belge testine sürüm denetimi |
| 0.18.8 | Sürüm kuralı (PATCH / MINOR / MAJOR) belgelere yazıldı, CHANGELOG sırası testle denetleniyor |
| 0.19.0 | `baslat.bat` TikTok adını sorar; `TUNNEL=1` ile cloudflared tüneli (`src/tunnel.js`), panelde karekod (`admin/qr.js`) |
| 0.20.0 | ZIP ile indirilen klasör `baslat.bat`'tan Git olmadan güncellenir (`scripts/zip-guncelle.js`) |
| 0.20.1 | Dik tablette sahne yanlara uzar (`STAGE_W` değişken, `SAFE_W` sütunu), yatay dokunmatik ekranda uyarı (`body.yatay`) |
| 0.21.0 | TikTok 2.x olaylarında kullanıcı adı `displayId`'den okunur, seri hediye `gift.type`; overlay komut ipuçları (`suggestTip`) ve komut tabelası (`#komutlar`, `?komutlar=`) |
| 0.22.0 | Mac için `baslat.command` (çift tıklanan menü, Windows'takiyle aynı) ve Masaüstüne uygulama simgesi; ZIP güncellemesi çalıştırılabilir izni korur |
| 0.22.1 | Mac Gatekeeper uyarısı: README / KURULUM'da Yine de Aç ve `xattr` adımı; `baslat.command` açılışta klasörün karantina işaretini kaldırır |
| 0.22.2 | 32 sorun düzeltmesi: `processInitialData: false`, ESM için `import` yedeği, bozuk kayıtta yedekten açılış, `autoSession` (yeni oda / 12 saat), `safeCount`, sağlam `migrate`, SSE geri basıncı, SIGHUP kaydı, gecikmiş hafta kapanışı; panelde sayfa içi onay kutusu (`ask`); overlay'de dikey yazı sınırı; ZIP güncellemesinde `package.json` en son |
