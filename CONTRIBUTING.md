# Katkı rehberi

Sanal Memleket'te geliştirme yapmak isteyen herkes (insan ya da yapay zeka) için kısa rehber.
Önce [README](README.md)'yi, kod için [Nasıl çalışır?](docs/MIMARI.md) belgesini okuyun.
Kısa bir başlangıç ve projenin güncel durumu için [Geliştirme bağlamı](docs/BAGLAM.md) yeterlidir
(yapay zeka oturumları her işe bununla başlar).

## Geliştirme ortamı

Gerekenler: Node.js 22.9 veya üstü, Git. Projenin dış bağımlılığı yoktur; tek paket TikTok
bağlantısı için `tiktok-live-connector`'dır (isteğe bağlı).

```bash
git clone https://github.com/rifatcan98/sanal-memleket.git
cd sanal-memleket
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev                 # dosya değişince sunucu kendini yeniden başlatır
```

- Overlay: <http://127.0.0.1:3000/overlay/>
- Yönetim ve test paneli: <http://127.0.0.1:3000/admin/>

`.env` içinde `TIKTOK_USERNAME` boş bırakılırsa oyun yalnızca panelin simülatörüyle çalışır.
Geliştirme için bu yeterlidir. Asıl köyünüzü bozmamak için ayrı bir kayıt dosyası kullanın:
`DATA_FILE=data/gelistirme.json npm run dev`.

## Testler

Her değişiklikten sonra ikisini de çalıştırın:

```bash
npm test               # oyun kuralları, TikTok olayları, sunucu güvenliği, kayıt, belge uyumu
npm run test:overlay   # overlay'i gerçek tarayıcıda açıp JS hatası arar (Playwright yoksa atlanır; GitHub'da atlanmaz)
```

- Oyun kuralı değiştiyse `tests/village.test.js`'e test ekleyin.
- Yeni bir sunucu ucu eklediyseniz `tests/server.test.js`'deki güvenlik testini güncelleyin.
- `tests/docs.test.js` belgelerin kodla uyumunu dener. Kırılırsa kodu değil belgeyi düzeltin:
  yeni uç, olay, adres parametresi ya da test dosyasını `docs/MIMARI.md`'ye yazın; silinen ya
  da adı değişen fonksiyonu belgelerde de değiştirin.
- Görsel değişiklikleri panelin **Hazır senaryolar**ıyla ve farklı saat, mevsim ve hava
  ayarlarıyla gözle kontrol edin. Kalabalık için **Otomatik yayın simülasyonu**nu kullanın.

## Değişmemesi gereken kurallar

Bu kurallar kodda tek bir yerde yazmaz ama bozulursa yayın, hesap ya da izleyici zarar görür.

1. **Şans mekaniği yok.** Çark, çekiliş, kasa, rastgele ödül, kumar benzeri hiçbir şey eklenmez.
   Bir hediyenin ne yapacağı baştan bellidir. TikTok LIVE kuralları şans oyunlarını yasaklar.
   (Köylülerin yürüyüşü gibi yalnızca görsel rastgelelik sorun değildir.)
2. **Yönetim paneli ve API internete kapalı kalır.** Sunucu `127.0.0.1`'de dinler. Tünelden
   (Cloudflare Tunnel vb.) gelen isteklere yalnızca `/`, `/overlay/…` ve `/events` açıktır
   (`src/server.js` → `isRemote`, `isPublicPath`). Yeni bir uç eklerken bunu genişletmeyin;
   yeni GET sayfaları da varsayılan olarak kapalı kalmalıdır.
3. **Eski köy kayıtları bozulmaz.** `state`'e yeni alan eklerseniz `createState`'e varsayılanını,
   `migrate`'e eski kayıtları tamamlayan satırı ekleyin. İzleyicilerin haftalarca kurduğu köy
   güncellemeden sonra da açılmalı.
4. **Ekran güvenli alanı.** Sahne 1080×1920'dir. Üst 0–200 px ve alt 1300–1920 px'i TikTok
   uygulaması kapatır; önemli her şey arada durur (`?guides=1` ile görün).
5. **Kalabalıkta okunabilirlik.** Aynı anda en fazla 5 isim ve 2 konuşma balonu gösterilir
   (`MAX_NAMES`, `MAX_BUBBLES` ve süreler `overlay/app.js`'in başında). Bu sınırlar, 30 kişi
   aynı anda yazınca ekran okunmaz hale geldiği için kondu; artırmayın.
6. **Ücretsiz ev ve yayıncı işlemleri sıralamaya elmas eklemez.** Muhtarlık yalnızca gerçek
   hediyelerle kazanılır.
7. **Oyun mantığı saf kalır.** `src/village.js` ağ, dosya ya da zamanlayıcı kullanmaz; durumu
   değiştirip olay listesi döndürür. Böylece TikTok olmadan test edilebilir.
8. **Dış bağımlılık eklemeyin.** Overlay ve panel düz HTML/CSS/JS'dir; derleme adımı yoktur.
   Görseller ve sesler kodla üretilir (resim ya da ses dosyası yok). Gerekirse önce tartışın.
9. **Gizli bilgiler depoya girmez.** `.env`, `data/` ve `config/local.json` git'e eklenmez.
   `TIKTOK_SESSION_ID` hesaba erişim sağlar; hiçbir yere yazmayın.

## Dil ve stil

- Kullanıcıya görünen her metin, kod yorumları, belgeler ve commit mesajları **Türkçe**.
  Kod tanımlayıcıları İngilizce ya da Türkçe olabilir; dosyanın mevcut düzenine uyun.
- Mevcut kod stiline uyun: 2 boşluk girinti, noktalı virgül, tek tırnak, `'use strict'`.
- Komut örneklerini hem Windows (`npm.cmd`, PowerShell) hem macOS için düşünün; yayıncı
  Windows'ta da Mac'te de çalışıyor.

## Sürüm ve belgeler

Her birleştirilen değişiklikte:

1. `package.json`'daki sürümü aşağıdaki **sürüm kuralına** göre artırın.
   `package-lock.json`'daki iki `version` satırı da aynı olmalı (`npm install` kendisi düzeltir).
2. [CHANGELOG.md](CHANGELOG.md)'nin en üstüne ne değiştiğini yayıncının anlayacağı dille yazın;
   [docs/BAGLAM.md](docs/BAGLAM.md)'nin "Güncel durum" ve "Sürüm geçmişi" bölümlerini de
   güncelleyin (sürüm satırını `tests/docs.test.js` denetler).
   Sürüm `main`'dekinden büyük olmalı: PR açmadan önce `main`'i dalınıza birleştirin. Aynı anda
   iki PR aynı sürüm numarasını alırsa ikincisi çakışır ve otomatik birleşmez; sonra açılanın
   sürümünü `main`'deki yeni sürümden, aynı kuralla yeniden hesaplayın.
3. Davranış değiştiyse ilgili belgeyi güncelleyin:
   - Oynanış, ayarlar, panel, görünüm: [README](README.md) (yeni görsel özellikler README'nin
     **Görünüm** bölümüne de kısaca yazılır)
   - Kurulum, yayın, sorun giderme: [docs/KURULUM.md](docs/KURULUM.md)
   - Kod, olaylar, API: [docs/MIMARI.md](docs/MIMARI.md)
   - İnternete açma: [docs/INTERNET.md](docs/INTERNET.md)
   - Veri yapısı, yeni tuzak ya da dersler: [docs/BAGLAM.md](docs/BAGLAM.md)
   - Yapılan / yeni fikirler: [docs/GELISTIRME-NOTLARI.md](docs/GELISTIRME-NOTLARI.md)

### Sürüm kuralı (her güncellemede, istisnasız)

Sürüm `MAJOR.MINOR.PATCH` biçimindedir ve her güncellemede `main`'deki sürümden **tam bir adım**
artar; numara atlanmaz, geri gidilmez:

| Adım | Örnek | Ne zaman |
| --- | --- | --- |
| **PATCH** | `1.2.3` → `1.2.4` | Düzeltmeler ve küçük güncellemeler (hata düzeltme, belge, paket güncelleme, küçük ayar) |
| **MINOR** | `1.2.3` → `1.3.0` | Orta boy güncellemeler, yeni özellikler; PATCH `0`'a döner |
| **MAJOR** | `1.2.3` → `2.0.0` | Büyük güncellemeler; MINOR ve PATCH `0`'a döner |

- Kararsız kalırsanız küçük olanı değil, değişikliğin gerçek boyutunu seçin: yeni bir oynanış
  özelliği, komut, bina ya da panel aracı en az MINOR'dur.
- MAJOR'a geçiş (ör. `0.x` → `1.0.0`) yalnızca proje sahibinin kararıyla yapılır; yapay zeka
  asistanları MAJOR artırmadan önce sorar.
- Bir PR'da bir kez artırılır; aynı PR'a sonradan eklenen commit'ler sürümü yeniden artırmaz.
- `tests/docs.test.js`, CHANGELOG'daki ardışık her sürümün bu üç adımdan biri olduğunu denetler;
  kurala uymayan sürüm `npm test`'i kırar.

## Dal ve PR düzeni

- `main` her zaman çalışır durumda olmalı; doğrudan `main`'e commit atmayın.
- Değişikliği ayrı bir dalda yapın ve PR açın. PR açıklamasında **ne değişti**, **neden** ve
  **nasıl test edildi** yazsın (çalıştırılan testler, panelde denenen senaryolar).
- Görsel değişikliklerde ekran görüntüsü ekleyin. Görünüm belirgin değiştiyse README'deki
  görüntüleri de `npm run ekran-goruntuleri` ile yenileyin.
- Kontroller geçince PR kendiliğinden birleşir. Birleşmeden önce gözden geçirmek istediğiniz
  PR'ı **taslak** (draft) açın; hazır olunca "Ready for review" deyin.

PR'larda GitHub Actions, `npm test` ve overlay kontrolünü çalıştırır (Playwright ve Chromium
orada otomatik kurulur; kurulamazsa overlay kontrolü atlanmaz, başarısız olur). Kontroller başarılı
olduğunda aynı depodaki bir daldan açılmış PR otomatik birleştirmeye alınır; dış depolardan
açılan PR'lar otomatik birleştirilmez. Birleştirme yöntemi **squash**'tır.

Bu özelliğin çalışması için depoda **Settings → General → Pull Requests → Allow auto-merge**
seçeneğini açın. `main` dalı için **Settings → Rules → Rulesets** bölümünde `PR kontrolleri /
testler` durum kontrolünü zorunlu kılın. İsteğe bağlı olarak, testlerden ayrı bir insan
incelemesi şartı da ekleyebilirsiniz. Şartlar tamamlanana kadar PR açık kalır.
