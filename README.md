# Sanal Memleket

TikTok LIVE için izleyicilerle birlikte, haftalar boyunca kurulan kalıcı bir köy oyunu.
Yorum yazan köye taşınır, beğeniler ekini büyütür, hediye gönderenin adına ev, çeşme,
kahvehane yapılır. Haftanın en büyük destekçisi muhtar olur. Köy 100 eve ulaşınca
meydanda köy düğünü başlar ve herkes halaya durur.

Halay ve horon yayınlarının aksine her yayın sıfırdan başlamaz: köy kaydedilir,
izleyicinin evi ertesi gün de yerinde durur.

<p align="center"><img src="docs/ekran.png" width="360" alt="Overlay ekran görüntüsü"> <img src="docs/dugun.png" width="360" alt="Köy düğünü"></p>

## Nasıl oynanır?

| İzleyici ne yapar | Köyde ne olur |
| --- | --- |
| Yorum yazar | Adıyla köyde gezen bir köylü olur |
| Beğeni gönderir | Ekin büyür; dolunca hasat kutlaması yapılır |
| Küçük hediye (1–9 elmas, örn. gül) | Köye ağaç, çit ya da tavuk eklenir |
| Orta hediye (10–99 elmas) | Adına ev, çeşme, fırın veya kahvehane yapılır |
| Evi olan tekrar orta hediye gönderir | Yeni ev yerine **evi büyür**: kerpiç evden 2 katlı taş eve, sonra cumbalı ve bahçeli konağa |
| `!evim` yazar | Kamera o kişinin evine yaklaşır, ev parlar ve adı görünür |
| `!ben` (ya da `!neredeyim`) yazar | Kamera o kişinin köylüsüne yaklaşır, köylünün altında halka ve üstünde ok çıkar |
| `!kadın` / `!erkek` yazar (ör. `!kadın 3`) | Köylüsü kadın ya da erkek olur; numara 6 modelden birini seçer |
| `!çatı <renk>` yazar (ör. `!çatı mavi`) | Evi olan izleyicinin evinin çatısı seçtiği renge boyanır (kırmızı, mavi, yeşil, turuncu, mor, pembe, sarı, siyah, varsayılan) |
| Önceki yayından evi olan izleyici yeni yayında ilk kez yazar | Overlay'de bir kez *"hoş geldin, evin/konağın seni bekliyordu"* bildirimi çıkar |
| Büyük hediye (100+ elmas) | Köy meydanı, köprü veya düğün salonu yapılır; yapılınca havai fişek atılır |
| Haftanın en çok destek vereni olur | **Muhtar** seçilir, `!isim Yeni Ad` yazarak köyün adını değiştirebilir |
| Herkes birlikte beğeni gönderir | **Haftalık ortak görev** dolar; köye yel değirmeni, okul ya da hamam yapılır |
| Köy 25 / 50 / 100 haneye ulaşır | Kutlama; 100 hanede **köy düğünü** başlar, muhtar halay başı olur |

Köylü modelleri — erkek: 1 kasketli amca, 2 genç, 3 dede, 4 bereli, 5 sakallı, 6 şapkalı;
kadın: 1 yazmalı, 2 uzun saçlı, 3 topuzlu, 4 örgülü, 5 kısa saçlı, 6 nine. Seçim yapmayan izleyiciye
kullanıcı adına göre sabit bir model verilir. Seçim kayıtta saklanır.

Her ev katı bir hane sayılır: 2 katlı ev 2, konak 3 hane. Köylüler saate göre iş yapar:
sabah tarla ve çeşme, gündüz tarla ve meydan, akşam kahvehane, gece evinin önü.

Köyde yer kalmayınca köy kendiliğinden büyür, yeni arsalar açılır. Küçük hediyeler
arsa kaplamaz; bu sayede en sık gönderilen gül, köyü tek yayında doldurmaz.

Oyunda şans mekaniği yoktur: Hediyenin ne yapacağı baştan bellidir, çark, çekiliş
ya da rastgele ödül yoktur. TikTok LIVE kuralları şans oyunlarını yasaklar; bunu
böyle tutun.

## Belgeler

| Belge | İçerik |
| --- | --- |
| [Kurulum ve kullanım kılavuzu](docs/KURULUM.md) | Windows'ta sıfırdan kurulum, test, TikTok bağlama, TikTok LIVE Studio / OBS'e ekleme, iPad'den ekran paylaşımıyla yayın, her yayında yapılacaklar, güncelleme, yedekler, sorun giderme |
| [Overlay'i internete açma](docs/INTERNET.md) | LIVE Studio yerel adresi kabul etmezse Cloudflare Tunnel ile `https://` adres |
| [Nasıl çalışır?](docs/MIMARI.md) | Sistem şeması, dosyalar, oyun kuralları, olaylar, API, yeni bina / hediye ekleme |
| [Geliştirme bağlamı](docs/BAGLAM.md) | Geliştiriciler ve yapay zeka oturumları için başlangıç: güncel durum, mimari özeti, veri yapısı, teknik tuzaklar, sürüm geçmişi özeti |
| [Geliştirme notları](docs/GELISTIRME-NOTLARI.md) | Sıradaki iş adayları ve fikirler |
| [Konsept notları](docs/KONSEPT.md) | Neden bu oyun, haftalık yayın akışı önerisi |
| [Değişiklik günlüğü](CHANGELOG.md) | Hangi sürümde ne yapıldı |
| [Katkı rehberi](CONTRIBUTING.md) | Geliştirme ortamı, testler, değişmemesi gereken kurallar, PR düzeni |
| [AGENTS.md](AGENTS.md) | Yapay zeka kod asistanları için kısa talimatlar |

## Hızlı başlangıç (Windows ve Mac)

1. [Node.js](https://nodejs.org) LTS sürümünü kurun.
2. Projeyi indirin (`git clone https://github.com/rifatcan98/sanal-memleket.git` ya da **Code → Download ZIP**).
3. Klasördeki **`baslat.bat`** dosyasına çift tıklayın. İlk seferde TikTok kullanıcı adınızı
   sorar, paketleri kurar, sunucuyu başlatır ve yönetim panelini tarayıcıda açar. Menüde **1**
   köyü iPad / tablet için tünelle başlatır (panelde karekod), **2** yalnızca bu bilgisayarda.
4. Güncellemek için yine **`baslat.bat`**: açılan menüde **4** oyunu, **5** oyunu ve bütün paketleri
   günceller. Komut yazmanız gerekmez.

**Mac'te:** aynı menü **`baslat.command`** dosyasında; Finder'da çift tıklayın. Menüdeki **6**
Masaüstüne Dock'a sürüklenebilen bir **Sanal Memleket** uygulama simgesi oluşturur. İlk açılışta
macOS *"baslat.command açılmadı"* derse **Bitti**'ye basın (Çöp Sepeti'ne taşımayın), sonra
**Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç** (macOS 14 ve öncesinde: sağ tık → **Aç**)
([ayrıntı](docs/KURULUM.md#kolay-yol-macos-baslatcommand)).

Ayrıntılar ve sorun giderme için [kurulum kılavuzuna](docs/KURULUM.md) bakın.

## Kurulum (komut satırından)

Gerekenler: [Node.js 22.9](https://nodejs.org) veya üstü.

```bash
git clone https://github.com/rifatcan98/sanal-memleket.git
cd sanal-memleket
npm install          # TikTok bağlantısı için tiktok-live-connector paketini kurar
cp .env.example .env # Windows'ta: copy .env.example .env
```

`.env` dosyasına TikTok kullanıcı adını yazın:

```
TIKTOK_USERNAME=kullaniciadin
```

Çalıştırın:

```bash
npm start
```

- Overlay: <http://127.0.0.1:3000/overlay/>
- Yönetim paneli: <http://127.0.0.1:3000/admin/>

`TIKTOK_USERNAME` boş bırakılırsa oyun yalnızca simülatörle çalışır. Yayına
çıkmadan önce yönetim panelindeki simülatörle her şeyi deneyebilirsiniz.

> **Windows notu:** PowerShell "running scripts is disabled" hatası verirse `npm` yerine
> `npm.cmd` yazın (`npm.cmd install`, `npm.cmd start`) ya da Komut İstemi'ni (cmd) kullanın.

## Yayına ekleme

**TikTok LIVE Studio** veya **OBS**'te yeni bir tarayıcı (Browser/Link) kaynağı ekleyin:

- Adres: `http://127.0.0.1:3000/overlay/`
- Boyut: **1080 × 1920** (dikey yayın)
- Kamerayı köyün üstüne bindirmek isterseniz: `http://127.0.0.1:3000/overlay/?bg=transparent`

LIVE Studio kullanamıyorsanız köyü **iPad'de ya da telefonda** açıp TikTok uygulamasının ekran
paylaşımıyla (**CANLI → Mobil oyun**) yayınlayabilirsiniz: `baslat.bat` → **1** köyü bir tünel
adresiyle başlatır, yönetim panelinde adresin karekodu çıkar; iPad'in kamerasıyla okutup açın
(TikTok kullanıcı adınızı da `baslat.bat` sorar). Aynı Wi-Fi'de tünelsiz yol: `.env`'de
`HOST=0.0.0.0`. Adım adım:
[docs/KURULUM.md → iPad'den yayın](docs/KURULUM.md#ipadden-ya-da-telefondan-ekran-paylaşımıyla-yayın).

### Telefonda izlenmeye göre tasarım

Overlay her zaman 1080×1920'lik sabit bir sahne çizer ve pencereye sığacak şekilde
küçültür. Bilgisayarda tarayıcıda açtığınızda iki yanı boş bir telefon önizlemesi
görürsünüz; izleyici telefonda tam olarak bunu görür.

TikTok uygulaması ekranın üstünü (yayıncı adı, izleyici sayısı) ve altını (yorumlar,
hediye butonu) kendi arayüzüyle kapatır. Bu yüzden başlık, sıralama, bildirimler ve
köy meydanı orta alandadır; altta yalnızca beğeniyle büyüyen tarla vardır.
Kapalı alanları görmek için: `http://127.0.0.1:3000/overlay/?guides=1`

### Görünüm: izometrik köy, gece ve gündüz

Köy hafif yandan bakışlı (izometrik, 2.5D) çizilir. Evler, çeşme, fırın, kahvehane, saat
kuleli meydan, köprü ve düğün salonu kodla çizilir; resim dosyası gerekmez. Kamera köyün dolu
kısmına odaklanır; köy büyüdükçe uzaklaşır.

Işık bilgisayarın saatine göre değişir: sabah ve akşamüstü sıcak tonlar, gece karanlık bir köy,
yanan pencereler, fenerler ve ateş böcekleri. Bacalardan duman çıkar, ağaçlar ve başaklar
rüzgârda sallanır, çeşme akar, bayrak dalgalanır, köyün üstünden bulut gölgeleri geçer.

Mevsim (takvime göre ya da elle: ilkbahar çiçekleri ve kelebekler, sonbaharda düşen yapraklar,
kışın karlı çatılar, donmuş dere, kardan adam ve karda ayak izleri) ve hava (açık, yağmur, kar)
da panelden seçilir.

Diğer ayrıntılar:

- Binaların gölgesi güneşe göre döner. Sabah ve akşamüstü köy altın saat ışığı alır; gece yere
  fener ve pencere ışığı düşer.
- Yeni bina önce iskeleyle inşa edilir, sonra zıplayarak belirir.
- Köylülerin elinde işlerine göre çapa, testi ya da baston olur. Ev sayısı arttıkça köyde kedi,
  köpek, kaz ve inek dolaşır (yalnızca görsel).
- Düğünde halay alanına bayrak zinciri gerilir, davul ve zurna çalınır.
- Efekt hediyenin büyüklüğüne göre hep aynıdır: süse parıltı, binaya konfeti, büyük binaya havai
  fişek.
- Üst kartın rengi mevsime uyar; sayılar artınca kısa bir zıplama yapar.

Saat, gece karanlığı ve hareketli ayrıntılar yönetim panelindeki **Görünüm: gece-gündüz**
bölümünden ayarlanır ve OBS / LIVE Studio'daki overlay dahil tüm açık overlay'lere hemen uygulanır.
Ayar köy kaydında saklanır; sunucu yeniden başlasa da korunur.

Sadece tek bir sayfada denemek için adrese saat de yazabilirsiniz (panel ayarını o sayfa için geçersiz kılar):

- Gece: `http://127.0.0.1:3000/overlay/?saat=22`
- Akşamüstü: `http://127.0.0.1:3000/overlay/?saat=19`
- Bir günü 90 saniyede izlemek için: `http://127.0.0.1:3000/overlay/?saat=dongu`
- Binalarda tuhaf bir görüntü (donmuş duman, eksik parça) görürseniz bina önbelleğini kapatıp
  karşılaştırın: `http://127.0.0.1:3000/overlay/?onbellek=0`
- Sessiz anlarda kamera köye doğru çok yavaş yaklaşıp uzaklaşır. Kamera hiç oynamasın
  isterseniz: `http://127.0.0.1:3000/overlay/?kamera=sabit`
- Yazılı komutlar ekranda iki yerde hatırlatılır: başlığın altındaki ipucu hapı o ana uyan komutu
  açıklamasıyla gösterir; **komut tabelası** da 4 dakikada bir bütün komutları 12 saniye gösterir.
  Tabelayı kapatmak için `?komutlar=0`, sürekli göstermek için `?komutlar=hep`.

Kalabalıkta ekran karışmasın diye köylünün adı yalnızca yorum yazdıktan ya da hediye
gönderdikten sonraki 10 saniye görünür ve aynı anda en fazla 5 isim (en son yazanlar)
gösterilir. Yazan kişinin köylüsünün ayağının altında parlayan bir halka, başının üstünde
zıplayan bir ok çıkar; böylece izleyici kendini bulur. Konuşma balonu aynı anda en fazla 2 tanedir.
Kendini bulamayan izleyici `!ben` yazar, kamera köylüsüne yaklaşır.

İsimler hiçbir zaman üst üste binmez: Her yazı çizilmeden önce yer kontrolü yapılır,
doluysa yakına kaydırılıp ince bir çizgiyle sahibine bağlanır, yer yoksa önemi düşük
olan gizlenir (sıra: kamera etiketi > konuşma balonu > yeni bina > ev sahibi tanıtımı > halay başı >
aktif köylü > meydan).
Ayrıca köyde her 6 saniyede bir sıradaki bina öne çıkar ve sahibinin adı gösterilir;
böylece eski ev sahipleri de sırayla ekranda adını görür.

Yönetim panelini ayrı bir tarayıcı sekmesinde açık tutun. Haftayı kapatıp muhtarı
ilan etmek ve düğünü elle başlatmak buradan yapılır.

## Yönetim ve test paneli

`http://127.0.0.1:3000/admin/` adresindeki panelle yayına çıkmadan her şeyi deneyebilirsiniz:

- **Test izleyicileri:** İstediğiniz adla izleyici ekleyin ya da rastgele üretin; köydeki
  köylüler de listede görünür. ↑/↓ tuşlarıyla izleyici değiştirilir.
- **Seçili izleyici adına:** İstediğiniz yorumu yazdırın (Enter), hazır yorumları kullanın,
  beğeni gönderin, TikTok hediyelerini seri (combo) olarak atın veya elle elmas girin.
  Her hediyenin köyde ne yapacağı (süs, ev, büyük bina) butonun altında yazar.
- **Muhtar yap / !isim:** Haftanın kapanmasını beklemeden muhtarlığı ve köy adı değiştirmeyi test edin.
- **Canlı önizleme:** Panelin ortasında overlay'in telefonda nasıl göründüğü anında izlenir;
  TikTok'un kapattığı alanlar tek tıkla gösterilir.
- **Otomatik yayın simülasyonu:** Dakikadaki yorum, beğeni, hediye ve yeni izleyici sayısını
  ayarlayıp gerçek bir yayını taklit edin.
- **Hazır senaryolar:** 10 kişi katılsın, sohbet dalgası, gül yağmuru, büyük hediye yağmuru,
  sonraki hedefe / düğüne kadar doldur, hasat getir.
- **Olay günlüğü:** Yorum, beğeni, hediye ve sistem olayları filtrelenebilir.
- **Görünüm: gece-gündüz:** Gerçek saat, sabit saat (sabah / öğle / akşamüstü / gece hazır
  ayarları ya da kaydırıcı) veya hızlı döngü (bir gün 1–60 dakikada geçer). Gece karanlığının
  oranı ve bulut gölgesi, baca dumanı, ateş böcekleri, rüzgâr efektleri buradan açılıp kapanır.
- **Yayıncı hediyesi:** Seçili izleyiciye (canlı yayından gelenler listede 🏠 ile görünür) ödeme
  olmadan ev verir ya da evini büyütür. Haftalık sıralamaya ve muhtarlığa elmas eklemez.
- **İstenen yapıyı yaptır:** Seçili izleyiciye, **Köy adına** (canlı yayınlar için anonim) ya da
  rastgele test botuna istediğiniz yapıyı (kahvehane, köprü, düğün salonu, fırın, çeşme, ev, okul,
  hamam vb.) veya süsü tek tıkla (×1–×10) yaptırabilirsiniz; haftalık sıralamaya elmas eklemez.
- **Yapı istatistikleri:** Köy durumu bölümünde her yapı türünün (ev, kahvehane, köprü,
  düğün salonu, çeşme, fırın vb.) ve süslerin ayrı ayrı sayıları görünür.
- **Ev çatı rengi:** Seçili izleyicinin evinin çatısını panelden de boyayabilir ya da varsayılana döndürebilirsiniz.
- **Köylü görünümü:** Seçili izleyicinin köylüsünü otomatik / erkek / kadın yapar ve 6 modelden birini seçer.
- **TikTok bağlantı göstergesi:** Panelin üst çubuğunda TikTok'a bağlı olup olmadığı, yeniden deneme ve oda bilgisi görünür.
- **Kartpostal ve timelapse kareleri:** Önizlemenin altından tek tıkla 1080×1920 PNG kartpostal indirebilir,
  `data/kartpostallar/` klasörüne timelapse karesi kaydedebilir veya 1–15 dk arayla otomatik kare alabilirsiniz.
- **Mevsim, hava ve ses:** Mevsim, yağmur / kar, ses efektleri, düğünde davul-zurna ve ses seviyesi.
  Sesler tarayıcıda üretilir (ses dosyası yok); OBS / LIVE Studio'daki overlay'den çıkar,
  paneldeki önizleme sessizdir.
- **Yayın oturumu:** "Yayına başla" bu yayının sayaçlarını sıfırlar; "Yayın sonu özetini göster"
  overlay'de süre, yorum, beğeni, hediye, yeni bina ve en büyük destekçileri gösteren bir kart açar.
  TikTok yayını bitince özet kendiliğinden gösterilir.
- **Kaydı indir:** Köyün o anki kaydını JSON olarak indirir.

Panelin hediye listesindeki elmas değerleri yaklaşıktır; TikTok zaman zaman değiştirir.

## Testler

```bash
npm test               # Oyun kuralları, TikTok olayları, sunucu güvenliği, kayıt, belge uyumu
npm run test:overlay   # Overlay duman testi (gerçek tarayıcıda)
```

`npm test` belgelerin kodla uyumunu da dener (`tests/docs.test.js`): sürüm numaraları, API uçları,
olaylar ve adres parametreleri belgelerde eksiksiz mi, belgede adı geçen fonksiyonlar kodda var mı.
GitHub'da her PR'da iki test de çalışır; geçen PR otomatik olarak birleştirilir.

`npm run test:overlay` sunucuyu boş bir portta, geçici bir kayıt dosyasıyla
(`DATA_FILE`) başlatır; `/overlay/?saat=12` ve `/overlay/?saat=22` sayfalarını
Chromium'da açar, `/api/sim/chat` ve `/api/sim/gift` ile birkaç sahte olay gönderir
ve sayfada JavaScript hatası (`pageerror` ya da `console.error`) çıkmadığını kontrol
eder. Gerçek `data/koy.json` dosyanıza dokunmaz.

Bu test [Playwright](https://playwright.dev/) gerektirir; Playwright projenin
bağımlılıklarında yoktur. Kurulu değilse test bir uyarı yazıp atlanır (GitHub'daki PR
kontrollerinde ise başarısız olur; orada Playwright otomatik kurulur). Kurmak için:

```bash
npm install --no-save playwright
```

```bash
npx playwright install chromium
```

README'deki ekran görüntüleri (`docs/ekran.png`, `docs/dugun.png`) de aynı araçla, geçici bir
örnek köyden üretilir. Görünüm değişince yenileyin:

```bash
npm run ekran-goruntuleri
```

## Ayarlar

Varsayılanlar `config/default.json` içindedir. Değiştirmek istediğiniz alanları
`config/local.json` dosyasına yazın (bu dosya git'e eklenmez):

```json
{
  "likes": { "likesPerCropStep": 100, "cropStepsPerHarvest": 20 },
  "dugun": { "durationSeconds": 120 },
  "weeklyClose": { "enabled": true, "dayOfWeek": 0, "hour": 21 }
}
```

| Ayar | Ne işe yarar |
| --- | --- |
| `gifts.tiers` | Hangi elmas değerinin hangi binaları yaptıracağı |
| `milestones` | Kutlama hedefleri; `"event": "dugun"` olan hedef düğünü başlatır |
| `chat.joinKeywords` | Boşsa her yorum köye katılır; `["KÖY"]` yazılırsa sadece bu kelimeyle |
| `weeklyClose` | Haftayı otomatik kapatma (0 = pazar, saat 21'den sonra) |
| `weeklyGoal` | Haftalık ortak görev: `likes` hedef beğeni sayısı, `enabled: false` kapatır |
| `houses` | `upgrade: false` ev büyütmeyi kapatır, `maxLevel` en yüksek ev seviyesi |
| `chat.homeCommand` | Evini gösterme komutu (varsayılan `!evim`) |
| `chat.findCommands` | Köylüsünü bulma komutları (varsayılan `!ben`, `!neredeyim`) |
| `chat.renameCommand` | Muhtarın köy adını değiştirme komutu (varsayılan `!isim`) |
| `chat.roofCommands` | Ev çatı rengi komutları (varsayılan `!çatı`, `!cati`) |
| `chat.femaleCommands`, `chat.maleCommands` | Görünüm komutları (varsayılan `!kadın`, `!kız`, `!erkek`, `!adam`) |
| `village.villagerTimeoutMinutes` | Bu kadar dakika görünmeyen köylü ekrandan çıkar (binası kalır) |
| `village.maxDecor` | Köyde en fazla kaç süs (ağaç, çit, tavuk) durur; fazlasında en eskisi kalkar |
| `likes` | `likesPerCropStep` beğenide bir ekin adımı, `cropStepsPerHarvest` adımda bir hasat |
| `dugun.durationSeconds` | Düğünün kaç saniye süreceği |

Köy `data/koy.json` dosyasında saklanır, her gün `data/yedekler/` klasörüne bir yedek alınır.

## Önemli notlar

- **TikTok bağlantısı resmi değildir.** Topluluğun geliştirdiği
  [`tiktok-live-connector`](https://github.com/zerodytrash/TikTok-Live-Connector)
  paketi kullanılır. TikTok değişiklik yaptığında çalışmayı bırakabilir; paketi güncel tutun.
  Bu sürümde bağlantı kodu paketin 1.x ve 2.x olay biçimlerine göre yazıldı ve birim
  testleriyle denendi, ancak **gerçek bir canlı yayında henüz denenmedi**. İlk yayından
  önce kısa bir deneme yayını açın.
- TikTok, etkileşimli oyun kullanan yayınlarda hediyeleri kısıtlayabilir. Özgün içerik,
  konuşan bir yayıncı ve şans içermeyen mekanikler bu riski azaltır; garantisi yoktur.
- Sunucu varsayılan olarak yalnızca bu bilgisayardan erişilebilir (`127.0.0.1`).
  Cloudflare Tunnel gibi bir tünelle internete açılırsa dışarıdan yalnızca overlay görünür;
  yönetim paneli ve API tünelden gelen isteklere kapalıdır ([ayrıntılar](docs/INTERNET.md)).
  Yönetim API'si yalnızca JSON isteklerini ve aynı kaynaktan gelenleri kabul eder.

## Proje yapısı

```
src/village.js         Oyun kuralları (ağ ya da dosya kullanmaz, test edilebilir)
src/game.js            Olayları köye işler, kaydeder, overlay'e yayınlar
src/store.js           Kalıcı kayıt ve günlük yedek
src/server.js          HTTP sunucusu, canlı olay akışı (SSE), yönetim API'si
src/sources/tiktok.js  TikTok LIVE bağlantısı ve olay dönüştürme
overlay/               Yayında görünen ekran
admin/                 Yönetim ve test paneli
config/default.json    Varsayılan ayarlar
tests/                 Testler (npm test, npm run test:overlay)
scripts/               Yardımcı betikler (README ekran görüntüleri, TikTok kullanıcı adı)
docs/                  Kurulum kılavuzu, mimari, geliştirme bağlamı, konsept, ekran görüntüleri
.github/workflows/     GitHub'da PR kontrolleri ve otomatik birleştirme
baslat.bat             Windows'ta çift tıklayarak başlatma (TikTok adı, iPad tüneli) ve güncelleme menüsü
baslat.command         Mac'te aynı menü (çift tıklanır) + Masaüstüne uygulama simgesi
CHANGELOG.md           Değişiklik günlüğü
CONTRIBUTING.md        Katkı rehberi
AGENTS.md, CLAUDE.md   Yapay zeka kod asistanları için talimatlar
```

Ayrıntılı açıklama: [Nasıl çalışır?](docs/MIMARI.md)

## Yol haritası

- [ ] Gerçek canlı yayında TikTok bağlantısının denenmesi
- [ ] Gerçek kayıt davul-zurna ve köy sesleri (şu an tarayıcıda üretilen sesler var; proje ses
  dosyası kullanmıyor, eklemeden önce tartışılmalı)
- [ ] Timelapse karelerinden kendiliğinden kısa video (kareler panelden kaydediliyor; videoya
  çevirmek şimdilik elle)
- [ ] "Komşu köy kapışması": iki yayıncının köyleri arasında rekabet

## Lisans

MIT. Ayrıntılar için `LICENSE` dosyasına bakın.
