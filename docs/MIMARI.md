# Nasıl çalışır? (geliştirici notları)

Sanal Memleket bağımlılıksız bir Node.js sunucusudur. TikTok'tan (ya da test panelinden) gelen
yorum, beğeni ve hediyeleri köy kurallarına göre işler, sonucu dosyaya kaydeder ve
overlay'e canlı olarak gönderir.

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
| `src/store.js` | `data/koy.json`'a atomik yazma (önce `.tmp`, sonra yeniden adlandırma), günlük yedek, bozuk dosyayı ayırma. |
| `src/server.js` | HTTP sunucusu: statik dosyalar, `/events` (Server-Sent Events), yönetim API'si, ayar yükleme. |
| `src/sources/tiktok.js` | `tiktok-live-connector` 1.x ve 2.x olaylarını tek biçime çevirir; seri hediyeleri seri bitince toplar; kopunca artan beklemeyle yeniden bağlanır. |
| `overlay/` | 1080×1920 sabit sahne, canvas ile köy çizimi, isim yerleşimi, bildirimler. |
| `admin/` | Yönetim ve test paneli. |
| `config/default.json` | Varsayılan ayarlar. Değişiklikler `config/local.json`'a yazılır. |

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
  `startSession` sıfırlar, `sessionSummary` özet kartının verisini üretir.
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
| `home`, `home_none` | `!evim` yazıldı (kamera eve gider / evi yok) |
| `goal_complete` | Haftalık ortak görev tamamlandı |
| `view` | Görünüm ayarları değişti |
| `session_start`, `summary`, `summary_hide` | Yayın oturumu sıfırlandı / özet gösterildi / gizlendi |
| `reset` | Köy sıfırlandı |

## API

Sunucu yalnızca `127.0.0.1`'de dinler. `POST` istekleri `Content-Type: application/json` olmalı
ve başka bir siteden (`Origin`) gelmemelidir; bu, açık bir web sayfasının sahte hediye
göndermesini engeller.

| Uç | Açıklama |
| --- | --- |
| `GET /events` | Canlı olay akışı (SSE) |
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
| `POST /api/house/give` | `{ uid, nick, upgrade }` yayıncı hediyesi: ücretsiz ev ya da ev büyütme |
| `POST /api/villager/look` | `{ uid, nick, gender: "e" \| "k" \| null, model: 1–6 }` köylü görünümü |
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

- Sahne her zaman 1080×1920 çizilir ve CSS `transform: scale` ile pencereye sığdırılır;
  masaüstünde telefon önizlemesi gibi görünür.
- Güvenli alan: üst 0–200 px ve alt 1300–1920 px TikTok arayüzü altında kalır. Başlık, bildirimler
  ve köy meydanı arada durur.
- **İsim yerleşimi:** Her isim ve balon kutu olarak ölçülür, önem sırasına göre yerleştirilir
  (balon > yeni bina > ev sahibi tanıtımı > halay başı > aktif köylü > meydan). Yeri doluysa
  yakın konumlar denenir ve ince bir çizgiyle sahibine bağlanır; yer yoksa gizlenir.
  Aynı kişinin adı bir kez gösterilir; yazının her karede zıplamaması için son konum hatırlanır.
- **Ev sahibi tanıtımı:** Her 6 saniyede bir sıradaki bina parlayan halkayla öne çıkar.
- Adres parametreleri: `?bg=transparent`, `?guides=1`, `?saat=22` (saati sabitler), `?saat=dongu` (90 saniyede bir gün).

## Sık yapılacak değişiklikler

**Yeni bina türü eklemek**

1. `src/village.js` içindeki `BUILDING_INFO`'ya ekleyin: `cami: { label: 'cami', emoji: '🕌' }`.
2. `overlay/app.js` içindeki `EMOJI` ve `LABEL` tablolarına aynı anahtarı ekleyin.
3. `config/local.json`'da bir kademenin `buildings` listesine yazın.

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

`tests/village.test.js` oyun kurallarını, `tests/tiktok.test.js` TikTok olay dönüştürmesini dener.
Overlay ve panel elle (ya da panelin senaryolarıyla) test edilir.
