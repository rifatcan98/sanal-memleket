# Nasıl çalışır? (geliştirici notları)

Sanal Memleket bağımlılıksız bir Node.js sunucusudur. TikTok'tan (ya da test panelinden) gelen
yorum, beğeni ve hediyeleri köy kurallarına göre işler, sonucu dosyaya kaydeder ve
overlay'e canlı olarak gönderir.

> Kısa özet, güncel durum, köy kaydının yapısı ve öğrenilmiş tuzaklar için önce
> [Geliştirme bağlamı](BAGLAM.md)'na bakın; bu belge ayrıntılı başvuru kaynağıdır.

```mermaid
flowchart LR
  TT[TikTok LIVE] -->|tiktok-live-connector| SRC[src/sources/tiktok.js<br/>olayları tek biçime çevirir]
  ADM[Yönetim paneli<br/>admin/] -->|POST /api/sim/*| SRV
  SRC --> GAME
  SRV[src/server.js<br/>HTTP + SSE] --> GAME[src/game.js<br/>oyun motoru]
  GAME --> RULES[src/village.js<br/>köy kuralları]
  GAME --> STORE[src/store.js<br/>data/koy.json + yedek]
  GAME -->|olaylar + durum| SSE[/events SSE akışı/]
  SSE --> OV[overlay/<br/>yayında görünen ekran]
  SSE --> ADM
```

## Dosyalar

| Dosya | Görevi |
| --- | --- |
| `src/village.js` | Bütün oyun kuralları. Ağ, dosya veya zamanlayıcı kullanmaz; durum nesnesini değiştirir ve gösterilecek olayların listesini döndürür. Testler buna yazılır. |
| `src/game.js` | Kuralları çağırır, sonucu kaydettirir ve yayınlar. Saniyede bir `tick` (düğün süresi), dakikada bir köylü temizliği ve otomatik hafta kapanışı. |
| `src/store.js` | `data/koy.json`'a güvenli yazma: önce `.tmp` dosyasına yazar, sonra yeniden adlandırır (atomik). Windows'ta antivirüs ya da eşitleme aracı dosyayı kilitlerse (`EPERM`/`EACCES`/`EBUSY`) 50, 100, 200 ms arayla tekrar dener, yine olmazsa `.tmp`'yi hedefin üzerine kopyalar. Kayıt hatası sunucuyu durdurmaz (zamanlanmış kayıtta ve kapanışta günlüğe yazılır, son başarılı kayıt diskte kalır). Günlük yedek (`yedekler/<dosya adı>-YYYY-AA-GG.json`, açılan dosyanın adıyla), bozuk dosyayı ayırma; ana kayıt bozuksa en yeni sağlam yedeği açar (`loadLatestBackup`). |
| `src/server.js` | HTTP sunucusu: statik dosyalar, `/events` (Server-Sent Events), yönetim API'si, ayar yükleme. Tünelden gelen isteklere yalnızca overlay'i açar (`isRemote`, `isPublicPath`). |
| `src/tunnel.js` | `TUNNEL=1` iken `cloudflared` ile hızlı tünel açar (`startTunnel`), çıktıdan `https://….trycloudflare.com` adresini bulur (`parseTunnelUrl`), kapanırsa 5 kez yeniden dener. Windows'ta PATH yenilenmemişse winget'in kurduğu yeri de arar (`findCloudflared`). Durum `GET /api/tunnel` ile panele gider. |
| `baslat.command` | macOS başlatıcı: `baslat.bat`'ın menüsünün bash (3.2) karşılığı, ek olarak Masaüstüne `osacompile` ile uygulama simgesi. Bütün kod `ana()` fonksiyonunda (güncelleme dosyayı değiştirince bash bozulmasın), güncellemeden sonra `exec` ile yeniden açılır. cloudflared'ı Homebrew ya da `.araclar/` içine indirerek kurar (`CLOUDFLARED_PATH`). |
| `scripts/tiktok-hesap.js` | `baslat.bat`'ın TikTok kullanıcı adını sorup `.env`'ye (`TIKTOK_USERNAME`) yazdığı yardımcı; `@ad` ve profil bağlantısını da kabul eder (`normalizeUsername`, `setEnvValue`). |
| `scripts/zip-guncelle.js` | Git olmadan güncelleme: proje ZIP ile indirildiyse (`.git` yok) `baslat.bat` / `baslat.command` çağırır; GitHub'dan ZIP'i indirir, CRC'yi denetler, çalıştırılabilir izni (Mac) korur, `data/`, `.env`, `config/local.json`'a dokunmadan dosyaları yazar. Bağımlılıksız (`zlib`). |
| `admin/qr.js` | Bağımlılıksız karekod üreticisi; panel iPad / tablet adresini karekod olarak gösterir. |
| `src/sources/tiktok.js` | `tiktok-live-connector` 1.x ve 2.x olaylarını tek biçime çevirir; seri hediyeleri seri bitince toplar; kopunca artan beklemeyle yeniden bağlanır. Bağlanınca eski olayları işlemez (`processInitialData: false`); paket `require` ile açılamazsa (Node 22.9–22.11, ESM) `import` ile yükler (`loadLibrary`); hata nesnelerini `errorText` ile okunur yazar; yayın bitince `ended` durumunu korur; bağlanılan odayı `game.liveRoom`'a bildirir. |
| `overlay/` | 1080×1920 sabit sahne; izometrik köy çizimi, gece-gündüz, mevsim, ses, kamera, isim yerleşimi, bildirimler (ayrıntı aşağıda). |
| `admin/` | Yönetim ve test paneli. |
| `config/default.json` | Varsayılan ayarlar. Değişiklikler `config/local.json`'a yazılır. |
| `scripts/ekran-goruntuleri.mjs` | README görüntülerini (`docs/ekran.png`, `docs/dugun.png`) geçici bir örnek köyden üretir (`npm run ekran-goruntuleri`, Playwright gerekir). |
| `.github/workflows/` | PR'larda testler (`pr-kontrolleri.yml`) ve geçen PR'ı otomatik birleştirme (`pr-otomatik-birlestir.yml`). |

## Oyun kuralları (`src/village.js`)

- **Yorum** → yazan kişi köylü olur (`villager_join`), yorumu `say` olayıyla balon olarak gösterilir.
  `chat.joinKeywords` doluysa yalnızca o kelimelerle katılınır.
- **Beğeni** → `likesPerCropStep` beğenide bir ekin adımı, `cropStepsPerHarvest` adımda bir hasat.
- **Hediye** → elmas değerine göre kademe seçilir (`gifts.tiers`):
  - `decor: true` olan kademe (küçük hediyeler) ızgarada yer kaplamaz, süsleme katmanına eklenir
    (en fazla `maxDecor`, eskiler silinir). Böylece en sık gönderilen gül köyü doldurmaz.
  - Diğer kademeler ızgarada merkezden dışa doğru spiral şeklinde ilk boş kareye bina koyar.
    Merkez kare meydana ayrılmıştır. Kademe içindeki binalar sırayla döner; listede tekrar eden
    tür (örn. `ev`) daha sık çıkar.
  - Izgara dolunca `growColumns`/`growRows` kadar büyür ve binalar ortada kalacak şekilde kaydırılır
    (`grow` olayı). `maxGridWidth`/`maxGridHeight`'e ulaşılınca `grid_full`.
- **Hafta** → haftalık destekçi toplamları tutulur. `closeWeek` en çok elmas göndereni muhtar yapar
  ve tabloyu sıfırlar. Muhtar `!isim Yeni Ad` yazarak köyün adını değiştirebilir.
- **Ev seviyeleri** → evi olan izleyici orta hediye gönderirse en düşük seviyeli evi bir seviye
  büyür (`upgrade`, en fazla `houses.maxLevel`). Her seviye bir hane sayılır.
- **`!evim`** (`chat.homeCommand`) → kişinin evi varsa `home` (kamera o eve gider), yoksa `home_none`.
- **Görünüm** (`!kadın`, `!erkek`, isteğe bağlı numara 1–6) → `state.profiles[uid] = { gender, model }`;
  köylü ekrandan çıksa da saklanır, snapshot'taki köylülere eklenir (`look` olayı).
- **Yayıncı hediyesi** (`giveHouse`) → elmas ve destekçi kaydı olmadan ev verir ya da büyütür (`free: true`).
- **Haftalık ortak görev** (`weeklyGoal.likes`) → tüm beğeniler birlikte sayılır; dolunca köye
  sırayla yel değirmeni, okul, hamam yapılır (`goal_complete`, sahibi "Köy"). Hafta kapanınca sıfırlanır.
- **Yayın oturumu** (`state.session`) → yorum, beğeni, hediye, bina ve destekçi sayaçları;
  `startSession` sıfırlar, `sessionSummary` özet kartının verisini üretir. `autoSession` yeni bir
  TikTok yayın odasına bağlanınca (`session.roomId` değişince) ya da son etkinlikten (`session.lastAt`,
  `markSession`) 12 saat sonra sayaçları kendiliğinden sıfırlar; aynı odaya yeniden bağlanmak sıfırlamaz.
- **Ortak görevde yer yoksa** (ızgara en büyük boyutta ve dolu) görev tamamlanmış sayılmaz, ödül yanmaz.
- **Gelen sayılar** (`safeCount`): beğeni ve elmas sonlu, pozitif tam sayıya çevrilir; tek olayda üst
  sınır `MAX_LIKES_PER_EVENT`, `MAX_DIAMONDS_PER_GIFT`. `migrate` bozuk alanları (liste yerine `null`,
  sonsuz sayı) varsayılana döndürür.
- **Kilometre taşları** (`milestones`) → `houses` (hane sayısı: ev seviyeleri toplamı), `buildings` veya `harvests` türünde.
  `"event": "dugun"` olan hedef düğünü başlatır (`dugun.durationSeconds` sürer).

## Olaylar

Sunucu her değişiklikte `/events` akışına `{ events: [...], snapshot: {...} }` gönderir.

| Olay | Anlamı |
| --- | --- |
| `hello` | Bağlantı kuruldu (ilk mesaj, tam durum) |
| `villager_join` | Yeni köylü |
| `say` | Köylünün yorumu (balon) |
| `crop`, `harvest` | Ekin ilerledi / hasat |
| `decor`, `building` | Süs / bina eklendi |
| `grow`, `grid_full` | Köy büyüdü / yer kalmadı |
| `milestone` | Hedefe ulaşıldı |
| `dugun_start`, `dugun_end` | Düğün başladı / bitti |
| `muhtar`, `week_closed_empty`, `rename` | Hafta kapanışı ve köy adı |
| `villagers_left` | Uzun süre görünmeyen köylüler ekrandan çıktı |
| `upgrade` | Bir ev büyüdü (`level`; yayıncı hediyesiyse `free: true`) |
| `look` | Köylünün görünümü değişti (`gender`, `model`) |
| `find` | `!ben` yazıldı (kamera köylüye gider) |
| `house_max` | Yayıncı büyütmek istedi ama ev zaten en üst seviyede |
| `building_unique` | Panelden tekil bir yapı (ör. köy meydanı) ikinci kez yapılmak istendi |
| `home`, `home_none` | `!evim` yazıldı (kamera eve gider / evi yok) |
| `welcome_back` | Önceki yayından binası olan izleyici yeni yayında ilk kez yazdı |
| `roof`, `roof_none`, `roof_help` | `!çatı` ile çatı rengi değişti / evi yok / renk listesi |
| `goal_complete` | Haftalık ortak görev tamamlandı |
| `view` | Görünüm ayarları değişti |
| `session_start`, `summary`, `summary_hide` | Yayın oturumu sıfırlandı / özet gösterildi / gizlendi |
| `reset` | Köy sıfırlandı |

## API

Sunucu varsayılan olarak yalnızca `127.0.0.1`'de dinler. `HOST=0.0.0.0` ile aynı Wi-Fi'deki iPad /
telefon da overlay'i açabilir; sunucu açılışta bu adresleri yazar (`lanAddresses`). Tünelden ya da
ağdaki başka bir cihazdan (uzak) gelen isteklere yalnızca `/`, `/overlay/…` ve `/events` açıktır.
`isRemote` önce bağlantının geldiği adrese bakar (`isLoopback`), çünkü ağdaki bir cihaz `Host`
başlığını `127.0.0.1` diye uydurabilir; aşağıdaki diğer uçlar yalnızca bu bilgisayardan çalışır. `POST` istekleri `Content-Type: application/json` olmalı
ve başka bir siteden (`Origin`) gelmemelidir; bu, açık bir web sayfasının sahte hediye
göndermesini engeller.

| Uç | Açıklama |
| --- | --- |
| `GET /`, `GET /overlay`, `GET /admin` | `/overlay/` (paneldekiyse `/admin/`) adresine yönlendirir; adresteki ayarlar (`?saat=22`) korunur |
| `GET /events` | Canlı olay akışı (SSE); en çok 50 bağlantı, okumayan (donmuş) bağlantı 1 MB birikince kapatılır |
| `GET /overlay/poll?since=<seq>` | Akış çalışmazsa overlay'in saniyede bir sorduğu yedek uç (aşağıda *Veri akışı*); tünelden de açıktır |
| `GET /api/state` | Güncel durum |
| `GET /api/config` | Hediye kademeleri, hedefler, sohbet ayarları |
| `GET /api/export` | Köy kaydını JSON olarak indirir |
| `POST /api/sim/chat` | `{ uid, nick, text }` |
| `POST /api/sim/like` | `{ uid, nick, count }` |
| `POST /api/sim/gift` | `{ uid, nick, diamonds, giftName }` (diamonds = toplam elmas) |
| `POST /api/week/close` | Haftayı kapatır, muhtarı seçer |
| `POST /api/muhtar/set` | `{ uid, nick }` test için muhtar atar |
| `POST /api/view/set` | `{ timeMode: "auto" \| "fixed" \| "cycle", hour, cycleMinutes, nightDarkness (0–1), effects: { clouds, smoke, fireflies, sway }, season: "auto" \| "ilkbahar" \| "yaz" \| "sonbahar" \| "kis", weather: "acik" \| "yagmur" \| "kar", sound: { enabled, music, volume (0–1) } }` görünüm ayarları; verilmeyen alanlar değişmez |
| `GET /api/session` | Bu yayının özet verisi |
| `GET /api/tiktok` | TikTok LIVE bağlantı durumu (`simulator`, `connecting`, `connected`, `retrying`, `ended`, `unavailable`) |
| `GET /api/tunnel` | iPad / tablet tünelinin durumu (`off`, `starting`, `ready`, `retrying`, `missing`, `error`, `stopped`) ve `overlayUrl` |
| `GET /api/postcards` | `data/kartpostallar/` klasöründe biriken timelapse kare sayısı ve son dosya adı |
| `POST /api/house/give` | `{ uid, nick, upgrade }` yayıncı hediyesi: ücretsiz ev ya da ev büyütme |
| `POST /api/building/give` | `{ uid, nick, type }` yayıncı / bot işlemi: ödeme ve elmas olmadan istenen yapıyı veya süsü kurar (`uid: "__koy"` köy adına anonim kurar) |
| `POST /api/house/roof` | `{ uid, nick, color }` evi olan izleyicinin çatı rengini değiştirir (`null` varsayılana döndürür) |
| `POST /api/villager/look` | `{ uid, nick, gender: "e" \| "k" \| null, model: 1–6 }` köylü görünümü |
| `POST /api/postcard/save` | `{ dataUrl }` 1080×1920 PNG görüntüyü `data/kartpostallar/` klasörüne kaydeder |
| `POST /api/session/start` | Yayın sayaçlarını sıfırlar |
| `POST /api/session/summary` | Overlay'de yayın sonu özetini gösterir |
| `POST /api/session/hide` | Özeti gizler |
| `POST /api/dugun/start` | Düğünü başlatır |
| `POST /api/reset` | `{ "confirm": "SIFIRLA" }` köyü sıfırlar |

Örnek (PowerShell):

```powershell
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3000/api/sim/chat `
  -ContentType 'application/json' -Body '{"uid":"ali","nick":"Ali","text":"selam köy"}'
```

## Overlay (`overlay/`)

`overlay/index.html` başlığı (HUD), yardım baloncuklarını, bildirimleri, büyük duyuruyu ve
yayın sonu özetini HTML/CSS ile çizer. Köyün kendisi `overlay/app.js`'te tek bir `<canvas>`'a
her karede yeniden çizilir. Dosya tek bir IIFE'dir ve bölümlere ayrılmıştır
(`// ---------- … ----------` başlıklarıyla); aşağıdaki sıra dosyadaki sırayla aynıdır.

### Sahne ve güvenli alan

- Sahne 1080×1920 çizilir ve CSS `transform: scale` ile pencereye sığdırılır (`fitStage`);
  masaüstünde telefon önizlemesi gibi görünür. Ölçü `clientWidth`/`clientHeight`'tan alınır: iPad
  ve telefon tarayıcıları büyük sahne yüzünden `innerWidth`'i ekrandan büyük bildirir.
- Ekran 9:16'dan genişse (dik iPad / tablet) sahne yanlara uzar: `STAGE_W` 1080'den en fazla
  `STAGE_W_MAX`'a (1536) çıkar, yükseklik 1920 kalır; böylece ekran paylaşımlı yayında siyah şerit
  olmaz. Köyün yerleşimi ve kartpostal ortadaki `SAFE_W` (1080) sütununa göre yapılır; başlık ve
  bildirimler CSS `--yan` değişkeniyle bu sütuna kayar.
- Dokunmatik ekran yatay tutulursa `body.yatay` sınıfı "Tableti dik çevirin" uyarısını (`#yatay`)
  gösterir: TikTok yatay ekran paylaşımını izleyicinin telefonunda küçük bir kutu olarak verir.
- Güvenli alan: üst 0–200 px ve alt 1300–1920 px TikTok arayüzü altında kalır. Başlık, bildirimler
  ve köy arada durur. Köyün alt sınırı `MAP_BOTTOM`.
- Ayarlanabilir sınırlar dosyanın başındadır: `NAME_SHOW_MS`, `HIGHLIGHT_MS`, `MAX_NAMES`,
  `BUBBLE_MS`, `NEW_BUILDING_LABEL_S` (ve aşağıda `MAX_BUBBLES`, `SPOT_MS`, `CAM_MS`).

### Veri akışı

`connect()` `/events`'e bağlanır. Her mesajda `apply()` → `snap` (sunucunun `snapshot()`'ı)
güncellenir, `renderHud()` başlığı yeniler, `syncWalkers()` köylüleri eşler ve `handle(e)` her olayı
(bildirim, ses, parıltı, kamera) işler. Çizim `requestAnimationFrame` ile `frame()` → `drawWorld()`.

Akış birkaç saniye içinde hiç veri getirmezse (bazı tüneller/vekiller `text/event-stream`'i ara
bellekte tutabilir) overlay `connect()` → `poll()` ile saniyede bir `GET /overlay/poll?since=<seq>`
sorgusuna geçer. Sunucu her yayına bir sıra numarası (`seq`) verir ve son 200 mesajın olaylarını
saklar; `since` eskiyse ya da sunucu yeniden başladıysa tam durum döner.

### İzometrik çizim

- **Kamera görünümü** (`computeView`): ızgaranın tamamı değil, binaların kapladığı alan + 2 kare
  kenar boşluğu (en az 9×9) gösterilir. Köy büyüdükçe uzaklaşır. `computeLayout` kare boyunu (`L.tw`)
  ve ekrandaki konumu hesaplar. Adanın sol ve sağ ucu en fazla bir kare ekran dışına taşabilir
  (`sideCrop`; uçlarda bina varsa taşmaz). Köylüler ekran dışındaki uçlara gitmez (`onScreen`).
- **Koordinatlar:** `iso(gx, gy, z)` ızgara konumunu ekrana çevirir (2:1 izometrik).
  Bina çizerken `pt(o, a, b, z)` kullanılır: `o` karenin merkezi, `a`/`b` kare içindeki ızgara
  birimi, `z` piksel yüksekliği. `+b` yüzü sol ön, `+a` yüzü sağ öndür.
- **Temel şekiller:** `box` (kutu, yüzler otomatik gölgelenir), `gable` (beşik çatı), `pyramid`
  (üçü de `outline` ile dış hatlarına ince koyu kontur çizer),
  `faceA`/`faceB` (duvara pencere, kapı), `windowQ` (gece yanan pencere), `smoke`.
- **Ada kenarı:** `drawIslandSide` yan yüzleri katman katman çizer (zemin önbelleğinde).
- **Evler:** `drawHouse` seviyeye göre malzeme seçer: 1 kerpiç (`adobeMarks`), 2 taş zemin kat
  (`stoneCourses`), 3 ahşap çatkı ve cumba (`timberFrame`, `drawCumba`). Pencere ışıklarının
  seçimi (`hash(b.id)` bitleri) `groundLights` ile aynı olmalı.
- **Binalar:** her tür için bir `drawX(o, b, now)` fonksiyonu vardır ve `DRAW` tablosunda kayıtlıdır;
  çizdiği yüksekliği döndürür (etiket konumu için). Tabloda olmayan tür ev gibi çizilir.
  Zemin katmanı (gölge, meydan taşları, dere) `drawBuildingGround`'da köylülerden önce çizilir.
- **Derinlik sırası:** binalar, süsler ve köylüler `gx + gy` değerine göre sıralanıp arkadan öne
  çizilir. Düğünde köy hafifçe karartılır, halay alanı ve oyuncular en üste çizilir.
- **Zemin önbelleği** (`renderGround`): çayır, tarla toprağı ve ada ayrı bir canvas'a çizilir;
  yalnızca görünüm, ışık ya da mevsim değişince yeniden çizilir.
- **Tarla önbelleği** (`drawField`): başaklar ekin durumu, ışık ya da yerleşim değişince bir kez
  çizilir; rüzgâr açıksa ince yatay şeritler farklı kaydırılarak kopyalanır. Ekin oranı her
  beğenide değiştiği için önbellek anahtarında `FIELD_STEPS` (20) kademeye yuvarlanır; yoksa
  yoğun beğenide tarla her olayda baştan çizilir ve kare süresi fırlar. Yeniden çizimde bir başak
  öbeğinin sapları ve başları iki küçük resme bir kez çizilir, tarlaya tam piksele oturtularak
  kopyalanır (`drawFieldStems`); önce bütün saplar, sonra bütün başlar.
- **Bina önbelleği** (`drawBuildingCached`, `renderSprite`): binanın durağan kısmı küçük bir tuvale
  bir kez çizilir ve her karede kopyalanır. Çizim modu `paint` ile seçilir: `'static'` önbelleğe
  çizer, `'live'` yalnızca canlı parçaları çizer (diğer komutlar `nullCtx`'e gider). **Animasyonlu
  ya da her karede değişen bir parça eklerken onu `live(() => { ... })` içine yazın**; `glow` ve
  `smoke` kendiliğinden canlıdır. Önbellek anahtarı ışık (`tintKey`, `sky.night`), mevsim, konum,
  kare boyu, ev seviyesi ve çatı rengidir; çizimi başka bir duruma bağlarsanız anahtara ekleyin.
  Kamera yakınlaştırırken, bina doğarken ve `NO_CACHE` türlerinde (çeşme) önbellek kullanılmaz.
  Bir karede en fazla `SPRITE_BUDGET` bina yeniden çizilir.

### Işık, mevsim ve hava

- `updateSky()` her karede saati bulur (`clockHours`: panel ayarı `snap.view` ya da `?saat=`),
  `sky.night`, `sky.dark` (gece karanlığı ayarıyla çarpılmış), `sky.warm` ve `sky.over`
  (bulutlu hava) değerlerini hesaplar.
- **Her renk `tint(hex)`'ten geçer**; gece maviye ve karanlığa, akşamüstü sıcağa, yağmurda griye
  çekilir. Sonuçlar önbelleğe alınır. Gece yanan şeyler (`windowQ`, fenerler) `raw` renkle ve
  `glow()` ile çizilir, `tint`'ten geçmez. Yeni bir renk eklerken `poly(pts, '#rrggbb')` kullanın.
- `pal()` mevsimin renk paletini verir (`PALETTES`); kışın çatılara kar `gable`/`pyramid` içinde eklenir.
- Sabah ve akşamüstü (`sky.warm`) `drawGoldenHour` sahneye pembe alt ton ve güneş köşesinden
  sıcak ışık ekler (saydam arka planda çizilmez); gölgeler `sunShadow` ile uzar (aşağıda).
- `drawFieldShade` TikTok yorumlarının çıktığı alt alanı (y > `FIELD_SHADE_TOP`) yalnızca çizilmiş
  piksellerde koyulaştırır.
- **Zemin ayrıntıları:** `drawRoadDetail` (tekerlek izi, çakıl), `drawCobbles` (meydan taşları) ve
  `snowMounds` (kış) zemin önbelleğine çizilir. Her karede: `drawStream` (dere; kışın buz),
  `drawPuddles` (yalnızca yağmurda, boş karelerde), kapı önü patikaları (`addDoorPath`) ve duvar
  dibi koyuluğu (`aoInner`/`aoOuter`) gölgelerle birlikte `fillShadows`'ta tek seferde boyanır.
- **Ev süsleri:** `houseExtra` (biber dizisi, kilim, çamaşır ipi, leylek yuvası) ve nazar boncuğu
  `hash(b.id)` bitlerinden sabit seçilir. Kiremit sıraları `gable` içinde.
- **İnşaat:** `building` olayı `raising`'e eklenir; `BUILD_S` boyunca `drawScaffold` iskeleyi çizer
  (gölge düşmez), sonra bina `born` ile zıplayarak belirir ve `sparkle` çalışır.
- **Vinyet:** `drawVignette` gündüz kenarları karartır (gece `drawNightMood`).
- **Gölgeler:** `sunShadow` saate göre gölge yönünü ve boyunu verir; `addShadow` her binanın
  (`SHADOW` tablosundaki taban ve yükseklikle) gölgesini tek bir yola ekler, `fillShadows` bir kez boyar.
- **Gece:** `groundLights` fener ve pencere ışığını yere düşürür (zemin katmanında, köylülerin altında);
  `moonEdge` çatı mahyalarına ay ışığı çizer; `drawNightMood` köyün ortasını aydınlatıp kenarları karartır.
- `drawWeather` yağmur ve karı ekran düzleminde çizer; `drawFallingLeaves` (sonbahar) de ekran
  düzlemindedir. `drawButterflies` (ilkbahar/yaz gündüzü, açık hava) dünyada, parçacıklardan önce.
- **Kış:** `snowmanSpot` meydana yakın ilk boş kareyi seçer (derinlik sırasında `'s'`);
  `leaveFootprint` yürüyen köylülerin izini kaydeder, `drawFootprints` zeminde soldurarak çizer.

### Hayvanlar

- `animals` yalnızca overlay'de yaşar (sunucuda ve kayıtta yok). `updateAnimals` ev sayısına göre
  `ANIMAL_ORDER` sırasından hayvan ekler, binasız karelere yürütür; `drawAnimal` türüne göre çizer
  (derinlik sırasında `'a'`).

### Köylüler

- `syncWalkers` sunucudaki köylülerle eşler; `applyLook` kadın/erkek ve modeli
  (`snap.villagers[].gender/model`, yoksa kullanıcı adının hash'i) uygular.
- `pickDestination` saate göre iş seçer (tarla, çeşme, meydan, kahvehane, ev).
- `drawVillager` 6 erkek, 6 kadın modeli çizer; en son yazan kişilerde ayak altında halka ve
  başta ok çıkar (`recentSet`). `drawArms` kolları ve işe göre eşyayı (çapa, testi, baston) çizer;
  `w.back` ekranda yukarı yürüyen köylüyü arkadan gösterir.
- **Düğün:** `drawDugunFloor` halay alanını ve fenerleri, `drawBunting` bayrak zincirini (arka yarı
  oyunculardan önce, ön yarı sonra), `drawMusicians` davulcu ve zurnacıyı (`MUSICIANS`) çizer.
- **Efektler:** `twinkle` (süs, `newDecor`), `sparkle` (bina), `fireworks` → `runFireworks`
  (`BIG` türler ve konak). Parçacıklarda `dot`, `size`, `g` (yerçekimi) ve `drag` alanları var.

### Yazılar (isimler ve balonlar)

- Her isim ve balon kutu olarak ölçülür, önceliğe göre yerleştirilir (`placeOverlays`):
  kamera etiketi > balon > yeni bina > ev sahibi tanıtımı > halay başı > aktif köylü > meydan.
  Yeri doluysa yakın konumlar denenir ve ince bir çizgiyle sahibine bağlanır; yer yoksa gizlenir.
  Aynı kişinin adı bir kez gösterilir; yazının zıplamaması için son konum hatırlanır.
- Kalabalık sınırı: aynı anda en fazla `MAX_NAMES` isim ve `MAX_BUBBLES` balon.
- **Ev sahibi tanıtımı:** her `SPOT_MS`'de bir sıradaki bina parlar ve sahibinin adı görünür.

### Kamera, ses, özet

- **Kamera:** `!evim` (bina) ve `!ben` (köylü) istekleri sıraya girer (`requestHome`); `updateCamera`
  yakınlaştırır, `applyCam` dünyayı ölçekler, `camMap` etiket konumlarını aynı dönüşüme taşır.
- **Kamera nefesi** (`updateBreath`): `handle()` her olayda `breath.lastEventAt`'i yeniler;
  `BREATH_IDLE_MS` sessizlikten sonra tuval CSS `transform: scale()` ile en çok %1,8 büyür.
  Canvas'a dönüşüm eklenmez (önbellekli görüntüler her karede ölçeklenmesin diye).
- **HUD:** `setCount` sayı değişince `.bump` sınıfını verir; `body[data-mevsim]` üst kartın renk
  şeridini (`--mevsim`) seçer.
- **Ses** (`Sound`): Web Audio ile üretilir, dosya yoktur. `Sound.play('building')` gibi çağrılır;
  düğün müziği `musicTick` ile çalar. `?sessiz=1` (panel önizlemesi) ses çıkarmaz.
- **Yayın sonu özeti:** `summary` olayıyla `showSummary` HTML kartını doldurur.
- **iPad / telefon:** `keepAwake` ekran paylaşımı sırasında ekranın kararmaması için Screen Wake
  Lock ister (yalnızca `https` adreste çalışır; izin yoksa sessizce geçer). `index.html`'deki
  `apple-mobile-web-app-capable` etiketi "Ana Ekrana Ekle" ile açılınca adres çubuğunu gizler.

### Adres parametreleri

`?bg=transparent` (arka plan saydam), `?guides=1` (TikTok'un kapattığı alanlar), `?saat=22`
(saati sabitler), `?saat=dongu` (90 saniyede bir gün), `?sessiz=1` (ses yok), `?onbellek=0`
(bina önbelleği kapalı; görüntü farkı ararken karşılaştırmak için), `?kamera=sabit` (durgun
anlardaki yavaş kamera nefesi kapalı), `?komutlar=0` (ara sıra çıkan komut tabelası kapalı;
`?komutlar=hep` sürekli gösterir).

## Sık yapılacak değişiklikler

**Yeni bina türü eklemek**

1. `src/village.js` içindeki `BUILDING_INFO`'ya ekleyin: `cesme2: { label: 'kuyu', emoji: '🪣' }`.
2. `overlay/app.js` içindeki `EMOJI` ve `LABEL` tablolarına aynı anahtarı ekleyin (bildirimler için).
   Büyük binaysa `BIG` kümesine de ekleyin.
3. `overlay/app.js`'te `drawKuyu(o, b, now)` gibi bir çizim fonksiyonu yazıp `DRAW` tablosuna
   ekleyin. `drawFountain` ya da `drawBakery` iyi bir başlangıç örneğidir; çizilen yüksekliği
   döndürün. Fonksiyon yazılmazsa bina ev gibi görünür. Hareketli parçaları (`now`'a bağlı olanlar)
   `live(() => { ... })` içine alın; yoksa bina önbelleğinde donup kalırlar.
4. `config/local.json`'da (ya da varsayılan olacaksa `config/default.json`'da) bir kademenin
   `buildings` listesine yazın.
5. Panelden o kademede hediye göndererek gündüz, gece ve kış görünümünde kontrol edin.

**Yeni sohbet komutu eklemek** (ör. `!dans`)

1. `src/village.js` → `handleChat` içinde komutu ayrıştırıp bir olay döndürün
   (komut listesini `config.chat`'e koyun, varsayılanı kodda olsun). Test yazın.
2. `overlay/app.js` → `handle()` ve `admin/admin.js` → `logEvent()` içinde olayı karşılayın.
3. README'deki "Nasıl oynanır?" tablosuna ekleyin.

**Panelden ayarlanan yeni bir görünüm ayarı**

`defaultView` → `setView` (doğrulama) → `migrate` (`view` birleştirme) → overlay'de `view()` ile
okuma → panelde `renderView`/`bindView`. `POST /api/view/set` belgesini güncelleyin.

**Hediye kademelerini değiştirmek** (`config/local.json`)

```json
{
  "gifts": {
    "tiers": [
      { "id": "kucuk", "minDiamonds": 1, "decor": true, "buildings": ["agac", "cit", "tavuk"] },
      { "id": "orta", "minDiamonds": 5, "buildings": ["ev", "ev", "cesme", "ev", "firin", "ev", "kahvehane"] },
      { "id": "buyuk", "minDiamonds": 200, "buildings": ["meydan", "kopru", "dugun_salonu"] }
    ],
    "uniqueBuildings": ["meydan"]
  }
}
```

Not: `config/local.json` üst düzey anahtarları birleştirir; `gifts` gibi bir anahtarı yazarsanız
içindeki listeleri tam olarak yazın.

**Düğün hedefini değiştirmek:** `milestones` içinde `"event": "dugun"` olan satırın `count` değeri.

## Testler

```powershell
npm.cmd test
```

```powershell
npm.cmd run test:overlay
```

| Test | Ne dener |
| --- | --- |
| `tests/village.test.js` | Oyun kuralları: hediyeler, ev seviyeleri, komutlar, ortak görev, yayın özeti, kayıt uyumu |
| `tests/tiktok.test.js` | TikTok olaylarının tek biçime çevrilmesi, seri hediyeler, eksik olaylar |
| `tests/server.test.js` | Tünelden gelen isteklerin yalnızca overlay'e erişebildiği, bozuk istekler, kopan canlı akış, `/overlay/poll` |
| `tests/store.test.js` | Kaydın atomik yazılması, günlük yedek, Windows dosya kilidi (`EPERM`) durumları |
| `tests/baslat.test.js` | `baslat.bat` metin olarak denetlenir (CI Linux'ta): CRLF ve ASCII, eksik etiket, blok içinde kaçırılmamış parantez, menünün kendiliğinden başlatması, güncellemenin geçici kopyadan yapılması, yıkıcı git komutu olmaması, ZIP klasöründe Git'siz güncelleme |
| `tests/baslat-command.test.js` | `baslat.command` (macOS): LF ve ASCII, git'te 755, bash 3.2 uyumu ve `bash -n`, kodun tek fonksiyonda olması; menü geçici klasörde sahte `npm` / `open` ile gerçekten çalıştırılır (TikTok adı sorma, 15 sn sonra tünelle başlama, **2** ile tünelsiz) |
| `tests/tunnel.test.js` | Tünel: cloudflared çıktısından adresin bulunması, cloudflared yokken bilgi, kapanınca yeniden deneme, durdurma (sahte süreçle) |
| `tests/tiktok-hesap.test.js` | `baslat.bat`'ın kullanıcı adı yardımcısı: `@ad` / bağlantı / geçersiz ad, `.env`'de yalnızca o satırın değişmesi |
| `tests/zip-guncelle.test.js` | Git olmadan güncelleme: ZIP açma (deflate / stored, CRC), `data/`, `.env`, `config/local.json` korunur, güvensiz yol reddedilir, aynı ya da eski sürüm yazılmaz, `baslat.command`'ın çalıştırılabilir izni korunur |
| `tests/docs.test.js` | Belgeler kodla uyumlu mu: sürüm numaraları (`docs/BAGLAM.md` dahil) ve sürüm kuralına göre artışları, API uçları, olaylar, adres parametreleri, test listesi, belgede adı geçen fonksiyonlar |
| `tests/overlay.smoke.mjs` | Overlay'i gerçek tarayıcıda (Playwright) açıp JS hatası olmadığını ve iPad / telefon ekranında sahnenin taşmadan sığdığını kontrol eder; Playwright yoksa yerelde atlanır, `CI=true` iken başarısız olur |

Görünüm ve panel ayrıca elle (panelin senaryolarıyla, farklı saat, mevsim ve havada) kontrol edilir.
GitHub'da her PR'da `npm test` ve `npm run test:overlay` çalışır (`.github/workflows/pr-kontrolleri.yml`);
geçen PR otomatik birleştirilir (`pr-otomatik-birlestir.yml`).

`tests/docs.test.js` kırılırsa kodu değil belgeyi düzeltin: yeni uç, olay, adres parametresi ya da
test dosyası eklediyseniz bu belgeye yazın; bir fonksiyonu silip adını değiştirdiyseniz belgede de
değiştirin; sürümü artırdıysanız `package-lock.json`'daki iki `version` satırını ve
`docs/BAGLAM.md`'deki "Güncel sürüm" satırını da güncelleyin.
Katkı kuralları için [CONTRIBUTING.md](../CONTRIBUTING.md).
