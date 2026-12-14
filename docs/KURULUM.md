# Kurulum ve kullanım kılavuzu

Bu kılavuz Windows için yazıldı ve hiç kurulum yapılmamış bir bilgisayarı varsayar.
macOS'taki farklar için [macOS'ta kullanım](#macosta-kullanım) bölümüne bakın.


## 1. Gerekenler

| Program | Neden | Nereden |
| --- | --- | --- |
| Node.js 22.9 veya üstü (LTS) | Sunucuyu çalıştırır | <https://nodejs.org> |
| Git (isteğe bağlı) | Projeyi indirip güncellemek için | <https://git-scm.com> |
| TikTok LIVE Studio veya OBS | Yayına overlay eklemek için | TikTok / <https://obsproject.com> |

Node sürümünü kontrol etmek için PowerShell'de:

```powershell
node -v
```

`v22.9.0` veya daha büyük bir sayı görmelisiniz.

## 2. Projeyi indirme

**Git ile (önerilen, güncellemesi kolay):**

```powershell
cd $HOME
git clone https://github.com/rifatcan98/sanal-memleket.git
cd sanal-memleket
```

**Git olmadan:** GitHub sayfasında **Code → Download ZIP** ile indirip bir klasöre çıkarın.

## 3. İlk çalıştırma

### Kolay yol: `baslat.bat`

Proje klasöründeki **`baslat.bat`** dosyasına çift tıklayın. TikTok kullanıcı adınız henüz
yazılmamışsa önce onu sorar (`@` ile ya da `@` olmadan, profil bağlantısını da yapıştırabilirsiniz);
`.env` dosyasına kendisi yazar. Sonra bir menü çıkar:

```
   TikTok hesabi: @kullaniciadiniz
   [1] Koyu baslat - iPad / tablet icin tunelle
   [2] Koyu baslat - yalnizca bu bilgisayarda
   [3] TikTok kullanici adini degistir
   [4] Oyunu guncelle, sonra baslat
   [5] Oyunu ve tum paketleri guncelle, sonra baslat
   [6] Cikis
```

Tuşa basmazsanız 15 saniye sonra köy kendiliğinden başlar (**1**). **1** köyü iPad / tablette
açılabilecek bir internet adresiyle (Cloudflare tüneli) başlatır; ayrıntı:
[iPad'den yayın](#ipadden-ya-da-telefondan-ekran-paylaşımıyla-yayın). **2** tünelsiz başlatır
(LIVE Studio ya da OBS aynı bilgisayardaysa bu yeter). İlk seferde paketleri kurar,
`.env` dosyasını oluşturur, sunucuyu başlatır ve yönetim panelini tarayıcıda açar.
Pencereyi kapatınca sunucu durur. Köy zaten başka bir pencerede açıksa yalnızca paneli açar.
Güncelleme seçenekleri için [8. bölüm](#8-güncelleme).

### Kolay yol (macOS): `baslat.command`

Mac'te aynı menü **`baslat.command`** dosyasındadır: Finder'da çift tıklayın, Terminal açılır.
Windows'taki bütün seçenekler (tünel, TikTok adı, güncelleme, 15 saniyede kendiliğinden başlama)
aynıdır; ek olarak **6** Masaüstüne **Sanal Memleket** uygulama simgesi oluşturur:

```
   [1] Koyu baslat - iPad / tablet icin tunelle
   [2] Koyu baslat - yalnizca bu bilgisayarda
   [3] TikTok kullanici adini degistir
   [4] Oyunu guncelle, sonra baslat
   [5] Oyunu ve tum paketleri guncelle, sonra baslat
   [6] Masaustune uygulama simgesi olustur
   [7] Cikis
```

- **Uygulama simgesi:** **6**'ya bir kez basın. Masaüstündeki **Sanal Memleket** uygulamasına çift
  tıklayınca bu menü açılır; simgeyi Dock'a ya da **Uygulamalar** klasörüne sürükleyebilirsiniz.
  Oyun klasörünü başka yere taşırsanız simgeyi **6** ile yeniden oluşturun.
- **İlk açılışta "açılmadı / Apple denetleyemedi" uyarısı:** İnternetten (özellikle **Download
  ZIP** ile) indirilen dosyaları macOS bir kez engeller; dosya bozuk ya da zararlı değildir, yalnızca
  imzasızdır. Uyarıda **"Çöp Sepeti'ne Taşı"ya basmayın, "Bitti"yi seçin.** Sonra şu yollardan biri:
  - **macOS 15 (Sequoia) ve sonrası:** **Sistem Ayarları → Gizlilik ve Güvenlik** → sayfanın
    altında *"baslat.command engellendi"* satırındaki **Yine de Aç** → parolanız → **Aç**. Bu
    sürümlerde sağ tıklayıp **Aç** demek artık işe yaramaz.
  - **macOS 14 ve öncesi:** `baslat.command`'a **sağ tıklayın → Aç → Aç**.
  - **Her sürümde (Terminal ile):** Aşağıdaki komut oyun klasöründeki bütün dosyaların
    "internetten indirildi" işaretini kaldırır (klasör yolu sizinkine göre; klasörü Terminal
    penceresine sürükleyip bırakırsanız yolu kendisi yazar):

    ```bash
    xattr -dr com.apple.quarantine ~/Downloads/sanal-memleket-main
    ```

  Bir kez yeterlidir: `baslat.command` açıldığında klasördeki işaretleri kendisi de temizler, **6**
  ile oluşturulan uygulama da bu uyarıyı vermez. `git clone` ile indirilen klasörde bu uyarı çıkmaz.
- **"İzin reddedildi" / dosya metin düzenleyicide açılıyorsa:** Terminal'de bir kez
  `chmod +x ~/sanal-memleket/baslat.command` yazın (klasör yolu sizinkine göre).
- **cloudflared** (iPad tüneli) yoksa **1** sorar; **E** derseniz Homebrew varsa `brew install
  cloudflared` ile, yoksa Cloudflare'in sayfasından oyun klasörüne (`.araclar/`) indirerek kurar.
- Köyü kapatmak için Terminal penceresinde **Ctrl+C**; köy kaydı otomatik kaydedilir.

### Elle

```powershell
npm.cmd install
copy .env.example .env
npm.cmd start
```

Ekranda şunu görmelisiniz:

```
[sunucu] Overlay:        http://127.0.0.1:3000/overlay/
[sunucu] Yönetim paneli: http://127.0.0.1:3000/admin/
[tiktok] TIKTOK_USERNAME boş: sadece simülatör çalışıyor.
```

> PowerShell `running scripts is disabled on this system` hatası verirse `npm` yerine
> `npm.cmd` yazın. Bu bir proje hatası değil, Windows'un güvenlik ayarıdır.

## 4. Yayına çıkmadan test etme

> **Deneme köyü:** Denemeler asıl köyünüze karışmasın isterseniz sunucuyu ayrı bir kayıt
> dosyasıyla başlatın. Bu ayar yalnızca o pencerede geçerlidir; `baslat.bat` her zaman asıl köyü açar.
>
> | Nerede | Komut |
> | --- | --- |
> | Komut İstemi (cmd) | `set "DATA_FILE=data/deneme.json"` ardından `npm.cmd start` |
> | PowerShell | `$env:DATA_FILE="data/deneme.json"; npm.cmd start` |
> | macOS Terminal | `DATA_FILE=data/deneme.json npm start` |

Tarayıcıda <http://127.0.0.1:3000/admin/> adresini açın. Panelin ortasında overlay'in
telefonda nasıl görüneceği canlı olarak gösterilir.

1. **İzleyici seçin:** Solda hazır test izleyicileri vardır. Yeni ad yazıp **Ekle**'ye basabilir
   veya **+5 rastgele** ile isim üretebilirsiniz. ↑/↓ tuşlarıyla izleyici değişir.
2. **Yorum yazdırın:** "Yorum yazdır" kutusuna istediğinizi yazıp Enter'a basın. Yorum, köylünün
   başında konuşma balonu olarak çıkar.
3. **Hediye gönderin:** Hediye butonlarının altında köyde ne yapacağı yazar (süs, ev / bina,
   büyük bina). "Seri" ile combo hediyeyi deneyebilirsiniz.
4. **Senaryoları deneyin:** "Düğüne kadar doldur" köyü 100 eve getirip düğünü başlatır,
   "Gül yağmuru" kalabalık bir anı taklit eder.
5. **Otomatik simülasyonu** başlatıp overlay'i birkaç dakika gerçek bir yayın gibi izleyin.
6. Denemeler bitince **Köyü sıfırla** ile temiz bir köyle başlayın (onay için `SIFIRLA` yazılır).

## 5. TikTok hesabını bağlama

`.env` dosyasını Not Defteri ile açın ve kullanıcı adınızı `@` olmadan yazın:

```
TIKTOK_USERNAME=kullaniciadin
```

Sunucuyu yeniden başlatın. Bağlantı ancak **siz canlı yayındayken** kurulur; yayında değilken
sunucu birkaç saniyede bir yeniden dener, bu normaldir:

```
[tiktok] Bağlanılamadı (@kullaniciadin şu an canlı mı?): ...
[tiktok] Bağlantı kurulamadı, 5 sn sonra yeniden denenecek.
```

Yayına girince şunu görmelisiniz:

```
[tiktok] @kullaniciadin yayınına bağlanıldı (oda 7xxxxxxxxxxxx).
```

> TikTok bağlantısı topluluğun geliştirdiği resmi olmayan `tiktok-live-connector` paketiyle
> yapılır ve bu sürümde gerçek bir yayında henüz denenmedi. İlk gerçek yayından önce kısa,
> birkaç kişilik bir deneme yayını açın.

### Deneme yayını: önce bağlantıyı test edin

Overlay'i yayına eklemeden önce TikTok'tan olayların geldiğini görmek en kolay yoldur:

1. Sunucuyu başlatın ve yönetim panelini açın.
2. **Telefondan** normal bir canlı yayın açın. Sunucu kullanıcı adınızla yayını dinler;
   yayının nereden yapıldığı fark etmez.
3. Sunucu penceresinde `yayınına bağlanıldı` satırını görün.
4. Bir arkadaşınız yayına girip yorum yazsın, `!kadın 2`, `!ben`, `!evim` yazsın, beğeni ve
   gül göndersin. Panelin olay günlüğünde ve önizlemede köye yansımalı.
5. Ev denemesi için para harcamayın: panelde izleyiciyi seçip **🏠 Ücretsiz ev ver**'e basın.
6. Yayını kapatınca yayın sonu özeti kendiliğinden açılmalı.

### Canlı yayın izni (yeni hesaplar)

TikTok canlı yayını her hesaba açmaz. Kurallar ülkeye göre değişir ve TikTok bunları
zaman zaman günceller. 2026 sonu itibarıyla üçüncü taraf kaynaklarda genellikle şu şartlar geçer
(resmi değildir):

- Canlı yayın için **18 yaş** ve yaklaşık **1.000 takipçi**.
- **TikTok LIVE Studio** için ayrıca hesabın en az 30 günlük olması; bazı ülkelerde ya da içerik
  türlerinde daha yüksek takipçi şartı (10.000'e kadar).
- **OBS için yayın anahtarı** (stream key) şartları sağlayan herkese hemen verilmeyebilir.

LIVE Studio "erişiminiz yok" diyorsa başka bir yayın programı bu engeli aşmaz; hepsi aynı
hesap iznine bakar. Durumunuzu LIVE Studio'daki **CANLI Yayın erişimi** bölümünde görebilirsiniz.
Hesap ya da "LIVE erişimi" satan kişi ve ajanslardan uzak durun; TikTok kurallarına aykırıdır.

**LIVE Studio açılmıyorsa:** TikTok uygulamasında **CANLI** düğmesi görünüyorsa köyü iPad'in ya
da telefonun ekranından yayınlayabilirsiniz; bir sonraki bölüme bakın.

### iPad'den (ya da telefondan) ekran paylaşımıyla yayın

Oyun yine **bilgisayarda** çalışır, TikTok'u dinler ve köyü kaydeder. iPad yalnızca köyü ekranında
gösterir; TikTok uygulaması da iPad'in ekranını yayına verir. İzleyicilerin yorum, beğeni ve
hediyeleri bilgisayardaki sunucuya gelir (sunucu yayını kullanıcı adınızla dinler, yayının nereden
yapıldığı fark etmez), köy de iPad'de anında değişir.

> Ekran paylaşımı da hesabın canlı yayın iznine bağlıdır. TikTok uygulamasında **CANLI**
> düğmesi ya da **Mobil oyun** seçeneği yoksa bu yol da açılmaz
> ([Canlı yayın izni](#canlı-yayın-izni-yeni-hesaplar)). Menü adları sürüme ve ülkeye göre değişebilir.

**1. Bilgisayar: iPad'in köyü açabilmesi**

**Kolay yol (tünel, önerilen):** `baslat.bat`'a (Mac'te `baslat.command`'a) çift tıklayın ve **1**'i seçin (ya da 15 saniye
bekleyin). Köy, iPad'in her yerden (aynı Wi-Fi şart değil, mobil veri de olur) açabileceği bir
`https://….trycloudflare.com/overlay/` adresiyle başlar.

- İlk seferde tünel programı **cloudflared** kurulu değilse `baslat.bat` sorar; **E** derseniz
  `winget` ile kurar (bir kez). Kurulamazsa köy tünelsiz açılır; elle kurulum: [INTERNET.md](INTERNET.md).
- Adres birkaç saniye içinde sunucu penceresinde yazar:
  `[tünel] iPad / tablet adresi: https://….trycloudflare.com/overlay/`
- **Yönetim panelinde** (sağ sütunun en üstü, Canlı Yayın modu) **📱 iPad / tablet bağlantısı**
  kartı çıkar: adresin **karekodu** ve **Kopyala** düğmesi. iPad'in kamerasını karekoda tutup
  çıkan bağlantıya dokunmanız yeter; adresi elle yazmanız gerekmez.
- Adres köy her açıldığında değişir. Ana ekrana eklediğiniz simge eski adresi açar; her yayından
  önce karekodu yeniden okutun (ya da simgeyi silip yeniden ekleyin).
- İnternetten yalnızca köy açılır; yönetim paneli ve API tünelden kapalıdır (403).
- macOS / elle: `.env`'ye `TUNNEL=1` yazın ya da `TUNNEL=1 npm start` ile başlatın.

**Wi-Fi ile (tünelsiz):** iPad ve bilgisayar **aynı Wi-Fi**'ye bağlı olsun. `.env` dosyasında `HOST` satırını değiştirin:

```
HOST=0.0.0.0
```

Sunucuyu yeniden başlatın (`baslat.bat` ya da `npm.cmd start`). Pencerede iPad'de açılacak adres yazar:

```
[sunucu] iPad / telefon (aynı Wi-Fi): http://192.168.1.23:3000/overlay/
```

- Windows Güvenlik Duvarı izin sorarsa **Özel ağlar**'ı işaretleyip izin verin (Genel ağları değil).
- Aynı ağdaki cihazlara yalnızca köy açıktır. Yönetim paneli yine yalnızca bu bilgisayardan,
  `http://127.0.0.1:3000/admin/` adresinden açılır; iPad'den `/admin/` açmaya çalışırsanız 403 görürsünüz.
- Bu adres modem yeniden başlayınca değişebilir; her yayından önce sunucu penceresine bakın.
- iPad başka bir ağdaysa (ör. mobil veri) Wi-Fi yerine yukarıdaki tünel yolunu kullanın.

**2. iPad: köyü tam ekran açma**

1. Safari'de adresi açın (panelin karekodunu okutun ya da sunucu penceresindeki adresi yazın); köy görünmeli.
2. **Paylaş** düğmesi (yukarı oklu kare) → **Ana Ekrana Ekle** → **Ekle**.
3. Ana ekrandaki **Köy** simgesinden açın. Böylece adres çubuğu ve sekmeler olmadan tam ekran açılır.
4. Sesin çıkması için köye bir kez dokunun. iPad'in sessiz modu kapalı, sesi açık olsun.

iPad'i **dik** tutun. Köy tabletin ekranını kenardan kenara kaplar; başlık ve köy ortada, izleyicinin
telefonunda görünen alanda durur. iPad **yatay** tutulursa köyün üstünde **"Tableti dik çevirin"**
uyarısı çıkar: TikTok yatay paylaşımı izleyicinin telefonunda küçük bir kutu olarak gösterir ve
yorumlar köyün altına denk gelmez.

**3. iPad ayarları (yayından önce bir kez)**

- **Ayarlar → Ekran ve Parlaklık → Otomatik Kilit → Hiçbir Zaman**: ekran kararmasın.
- **Denetim Merkezi → Odak → Rahatsız Etme**: bildirimler yayına çıkmasın.
- **Denetim Merkezi → Yön kilidi**: iPad'i dik tutup kilitleyin. Yayın başladıktan sonra iPad
  yan çevrilirse yayın yatay gider; yön kilidi bunu önler.
- iPad'i şarja takın; yayın ve ekran paylaşımı pili hızlı bitirir.

**4. TikTok'ta yayını başlatma**

1. TikTok uygulamasında **+ → CANLI → Mobil oyun** (ekran paylaşımı) seçin, başlığı yazın.
2. **CANLI yayına geç** → iOS'un **Yayını Başlat** penceresi açılır. Mikrofonla konuşacaksanız
   bu pencerede **Mikrofon**'u açın.
3. Geri sayım bitince ana ekrana dönün ve **Köy** simgesine dokunun. Artık izleyiciler köyü görür.
4. Yayını bitirmek için ekranın üstündeki kırmızı kayıt simgesine ya da TikTok uygulamasına dönüp
   **Bitir**'e dokunun.

Yayın sırasında TikTok uygulamasına geçerseniz izleyiciler o ekranı görebilir. Yorumları ve
hediyeleri bilgisayardaki yönetim panelinin **olay günlüğünden** ya da başka bir telefondan izleyin.

## 6. Overlay'i yayına ekleme

### TikTok LIVE Studio

1. Yayın yönünü **dikey** seçin.
2. **Kaynak ekle → Bağlantı** (Link / Tarayıcı; menü adları sürüme göre değişebilir).
3. Adres: `http://127.0.0.1:3000/overlay/`
4. **Özel çözünürlük** açık, **1080 × 1920**; **Her zaman aktif tut** açık; **Sesi aç** açık.
5. Kaynağı sahnenin tamamını kaplayacak şekilde yerleştirin.

> **"Doğru URL'yi girin" hatası:** LIVE Studio `http://127.0.0.1:3000` ve `http://localhost:3000`
> gibi yerel adresleri kabul etmeyebilir. Çözüm: [Cloudflare Tunnel](INTERNET.md) ile overlay'e
> `https://` bir adres verin ve LIVE Studio'ya o adresi yazın. İnternetten yalnızca overlay görünür;
> yönetim paneli yine yalnızca bu bilgisayardan açılır.
>
> Tünel kurmak istemezseniz **pencere yakalama** da olur: köyü ayrı bir pencerede açın
> (`start chrome --app=http://127.0.0.1:3000/overlay/ --window-size=540,980`) ve LIVE Studio'da
> **Pencere yakalama** kaynağıyla o pencereyi seçin. Bu yolda saydam arka plan çalışmaz,
> pencereyi simge durumuna küçültmeyin, ses için masaüstü sesini açmanız gerekebilir.

### OBS

1. **Kaynaklar → + → Tarayıcı** (Browser).
2. URL: `http://127.0.0.1:3000/overlay/`, Genişlik **1080**, Yükseklik **1920**.
3. **Ayarlar → Video**'da çözünürlüğü 1080×1920 yapın.

### Kamerayla birlikte

Kameranızı köyün arkasında göstermek için overlay adresine `?bg=transparent` ekleyin:
`http://127.0.0.1:3000/overlay/?bg=transparent`. Kamera kaynağını overlay'in altına koyun.

### Telefonda ne kapanır?

TikTok uygulaması ekranın üst kısmını (yayıncı adı, izleyici sayısı) ve alt kısmını (yorumlar,
hediye butonu) kendi arayüzüyle kapatır. Overlay önemli her şeyi orta alanda tutar.
Kapalı alanları görmek için: `http://127.0.0.1:3000/overlay/?guides=1`
(yönetim panelinde "TikTok'un kapattığı alanları göster" kutusu da aynı işi yapar).

## 7. Her yayında yapılacaklar

1. `baslat.bat` ile (veya `npm.cmd start`) sunucuyu başlatın. Tünel kullanıyorsanız onu da açın.
2. TikTok LIVE Studio / OBS'i açın, overlay kaynağının göründüğünü kontrol edin.
3. Yönetim panelini ayrı bir sekmede açık tutun ve kontrol edin:
   - **▶ Yayına başla**: bu yayının sayaçlarını sıfırlar (yayın sonu özeti sıfırdan sayar).
   - **Görünüm**: test için saati sabitlediyseniz **Gerçek saat**'e alın. Gece yayınlarında
     **Gece karanlığı** %60–70 telefonda daha okunur.
   - **Ses**: OBS / LIVE Studio'da kaynağın sesi açık mı? Paneldeki önizleme her zaman sessizdir.
4. Yayına girin; sunucu penceresinde "yayınına bağlanıldı" yazısını görün.
5. Haftanın son yayınında panelden **Haftayı kapat**'a basın; en büyük destekçi muhtar olur.
   (Otomatik kapatma için `config/local.json` içinde `weeklyClose` ayarını açabilirsiniz.)
6. Yayın bitince sunucu penceresinde **Ctrl+C**; köy otomatik kaydedilir.

## 8. Güncelleme

### Kolay yol: `baslat.bat` menüsü

Açık bir köy penceresi varsa kapatın (pencerede **Ctrl+C**), sonra **`baslat.bat`**'a (Mac'te
**`baslat.command`**'a ya da **Sanal Memleket** uygulamasına) çift tıklayın:

| Tuş | Ne yapar |
| --- | --- |
| **4** | Oyunun yeni sürümünü indirir (`git pull`), paketleri kurar (`npm install`) ve köyü başlatır. |
| **5** | 4'e ek olarak bütün paketleri, TikTok bağlantı paketi dahil, uyumlu en yeni sürüme günceller (`npm update`). |

Pencerede eski ve yeni sürüm numarası yazar. Komut yazmanız gerekmez.

- Köy başka bir pencerede açıksa menü önce onu kapatmanızı ister (açık sunucu paket dosyalarını kilitler).
- `package-lock.json`'daki yerel değişiklikler kendiliğinden geri alınır; npm bu dosyayı yeniden üretir.
- Proje dosyalarını elle değiştirdiyseniz güncelleme durur ve sorar: **E** değişiklikleri kenara
  koyar (`git stash`, geri almak için `git stash pop`) ve günceller, **H** güncellemeden başlatır.
- **Proje ZIP ile indirildiyse** (Git yok) güncelleme, oyunun ZIP'ini GitHub'dan kendisi indirip
  dosyaları yerine yazar (`scripts/zip-guncelle.js`). Köy kaydınız (`data/`), `.env` ve
  `config/local.json` olduğu gibi kalır. Bu 0.20.0 ile geldi.
- Proje Git ile indirilmiş ama Git çalışmıyorsa Git'i kurmanızı söyler; **5** seçildiyse
  paketleri yine de günceller.
- İnternet yoksa ya da bir hata olursa mesajı gösterir; bir tuşa basınca köy mevcut sürümle başlar.

> Menü 0.18.6 sürümüyle geldi. Daha eski bir `baslat.bat`'ınız varsa bu güncellemeyi bir kez
> aşağıdaki gibi elle yapın; sonrakiler menüden yapılır.
>
> **ZIP ile kurduysanız ve sürümünüz 0.20.0'dan eskiyse** menü güncelleyemez, bir kez elle yapın:
> GitHub'dan yeni ZIP'i indirip yeni bir klasöre çıkarın, eski klasördeki `data` klasörünü,
> `.env` dosyasını ve (varsa) `config\local.json`'u yeni klasöre kopyalayın. Sonrakiler menüden
> yapılır.

### Elle

Önce sunucuyu kapatın (pencerede **Ctrl+C**). Sonra:

```powershell
cd $HOME\sanal-memleket
git pull
npm.cmd install
npm.cmd start
```

Tarayıcıda ve TikTok LIVE Studio'da overlay'i yenileyin (tarayıcıda **Ctrl+F5**, LIVE Studio /
OBS'te kaynağın **önbelleği yenile** düğmesi). Köy kaydınız (`data/` klasörü) ve `.env`
güncellemeden etkilenmez; eski kayıtlar yeni sürüme kendiliğinden uyarlanır.

### Hangi sürüm kurulu?

```powershell
findstr version package.json
```

macOS'ta: `grep version package.json`. En son sürümü [CHANGELOG.md](../CHANGELOG.md)'nin en
üstünde görebilirsiniz. `git log --oneline -1` son indirilen değişikliği gösterir.

### `git pull` "untracked working tree files would be overwritten" diyorsa

```
error: The following untracked working tree files would be overwritten by merge:
        package-lock.json
```

`package-lock.json` dosyasını npm kendisi oluşturur; silmek güvenlidir:

```powershell
Remove-Item package-lock.json
git pull
npm.cmd install
```

(Komut İstemi'nde `del package-lock.json`, macOS'ta `rm package-lock.json`.)
Başka bir dosya adı yazıyorsa o dosyayı silmeden önce bir kopyasını alın.

## 9. Köy kaydı ve yedekler

| Dosya | İçerik |
| --- | --- |
| `data/koy.json` | Köyün güncel hali (binalar, muhtar, haftalık destekçiler…) |
| `data/yedekler/koy-YYYY-AA-GG.json` | Her gün otomatik alınan yedek (başka bir kayıt dosyasıyla açtıysanız, ör. `DATA_FILE=data/gelistirme.json`, o dosyanın adıyla: `gelistirme-YYYY-AA-GG.json`) |

`data/koy.json` bozulursa (ör. elektrik kesintisi) köy boş açılmaz: bozuk dosya
`koy.json.bozuk-…` adıyla saklanır ve en yeni sağlam yedek kendiliğinden açılır.

Bir yedeğe dönmek için sunucuyu durdurun, yedek dosyayı `data/koy.json` adıyla kopyalayın ve
sunucuyu başlatın. Panelden **Kaydı indir** ile o anki kaydı da indirebilirsiniz.

**İki bilgisayar kullanıyorsanız** (ör. Mac ve Windows) her birinin köyü ayrıdır; bir
bilgisayarda yapılan evler diğerinde görünmez. Köyü taşımak için iki bilgisayarda da sunucuyu
kapatın ve `data/koy.json` dosyasını diğer bilgisayarın `data/` klasörüne kopyalayın.
Yayını hangi bilgisayardan yapacaksanız köyü orada büyütün.

## 10. Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| `npm.ps1 cannot be loaded because running scripts is disabled` | `npm` yerine `npm.cmd` yazın ya da Komut İstemi (cmd) kullanın. Kalıcı çözüm: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `bad option: --env-file-if-exists` | Node sürümünüz eski. nodejs.org'dan güncel LTS'i kurun. |
| `git pull`: `untracked working tree files would be overwritten by merge: package-lock.json` | `package-lock.json`'u silip tekrar `git pull` ([ayrıntı](#git-pull-untracked-working-tree-files-would-be-overwritten-diyorsa)). |
| `baslat.bat` menüsünde güncelleme "Guncelleme yapilamadi" diyor | Üstündeki mesaja bakın: internet bağlantısı, `git pull` hatası ya da açık köy penceresi. Köyü kapatıp tekrar deneyin. Sorun sürerse [Elle](#elle-1) güncelleyin. |
| `git pull` sonrası sürüm hâlâ eski | `git status` ile `main` dalında olduğunuzu kontrol edin (`git checkout main`), sonra `git pull`. |
| `ERR_SOCKET_BAD_PORT` ya da `PORT değeri geçersiz` | `.env` içindeki satır tam olarak `PORT=3000` gibi olmalı; boşluk, tırnak ya da başka karakter olmasın. |
| `EADDRINUSE: address already in use :::3000` | Sunucu zaten açık ya da 3000 portu dolu. Açık pencereyi kapatın veya `.env` içinde `PORT=3001` yapın (adreslerde de 3001 kullanın). |
| Overlay eski görünüyor | `git pull` sonrası sunucuyu yeniden başlatın, tarayıcıda Ctrl+F5 yapın. |
| Overlay'de "bağlantı yok" yazıyor | Sunucu kapalı. `baslat.bat` / `npm.cmd start` ile başlatın. |
| Köy yeni düzende (18×18) görünmüyor | Eski köyler eski ızgarayla kaydedilir. Panelden **Köyü sıfırla**. |
| `[tiktok] "tiktok-live-connector" yüklü değil` | `npm.cmd install` çalıştırın. |
| TikTok'a bağlanmıyor | Canlı yayında olduğunuzdan ve kullanıcı adının `@` olmadan yazıldığından emin olun. Bazı hesaplarda `.env` içine `TIKTOK_SESSION_ID` gerekebilir (bu değer hesabınıza erişim sağlar, kimseyle paylaşmayın). Paketi güncelleyin: `npm.cmd update tiktok-live-connector`. |
| LIVE Studio "Doğru URL'yi girin" diyor | Yerel adres kabul edilmiyor. [Cloudflare Tunnel](INTERNET.md) ile `https://` adres kullanın ya da pencere yakalama kullanın ([6. bölüm](#6-overlayi-yayına-ekleme)). |
| LIVE Studio yayına izin vermiyor | Hesabın canlı yayın izni yok (yeni hesap, takipçi sayısı). Başka program bunu aşmaz; [Canlı yayın izni](#canlı-yayın-izni-yeni-hesaplar) bölümüne bakın. |
| Panelde "cloudflared kurulu değil" | `baslat.bat`'ı yeniden açıp **1**'i seçin ve kurulum sorusuna **E** deyin, ya da Komut İstemi'nde `winget install --id Cloudflare.cloudflared` ([INTERNET.md](INTERNET.md)). |
| iPad'de tünel adresi açılmıyor / eski adres | Tünel adresi köy her açıldığında değişir. Paneldeki karekodu yeniden okutun. Panelde "açılamadı" yazıyorsa internet bağlantısını kontrol edip köyü yeniden başlatın. |
| iPad'de köy adresi açılmıyor | iPad ve bilgisayar aynı Wi-Fi'de mi? `.env`'de `HOST=0.0.0.0` yazıp sunucuyu yeniden başlattınız mı? Windows Güvenlik Duvarı'nda Node.js'e **Özel ağlar** izni verin. Adres değişmiş olabilir: sunucu penceresindeki `iPad / telefon` satırına bakın ([ayrıntı](#ipadden-ya-da-telefondan-ekran-paylaşımıyla-yayın)). |
| iPad'de ekran kararıyor | **Ayarlar → Ekran ve Parlaklık → Otomatik Kilit → Hiçbir Zaman**. |
| iPad'de köyün sesi yok | Köye bir kez dokunun; iPad'in sessiz modunu kapatın. |
| Tünel adresinde `/admin/` 403 veriyor | Doğru: panel internetten kapalıdır. Paneli bu bilgisayarda `http://127.0.0.1:3000/admin/` adresinden açın. |
| Tünel penceresinde `stream … canceled` / `Request failed … /events` | Zararsız: bir tarayıcı sekmesi kapanınca ya da yenilenince canlı bağlantı kesilir. |
| Telefonda / tünel adresinde başlık görünüyor ama köy boş, isimler gelmiyor | Sürüm 0.10.2 veya üstüne güncelleyin (`git pull`). Eski sürümlerde canlı akış tünelde takılıyordu; yeni sürüm akış gelmezse 6 sn içinde kendiliğinden sorgulama moduna geçer. |
| Tünel adresi 502 / "Bad gateway" | Sunucu kapalı ya da port farklı. Önce `npm.cmd start`, sonra tünel. |
| Overlay'de deneme köylüleri görünüyor | `.env`'de `TIKTOK_USERNAME` boşsa yalnızca simülatör çalışır. Test köyünü temizlemek için panelden **Köyü sıfırla** ya da ayrı bir kayıt dosyası kullanın ([4. bölüm](#4-yayına-çıkmadan-test-etme)). |
| Hediyeler köye işlenmiyor | Seri (combo) hediyeler seri bitince işlenir; birkaç saniye bekleyin. Sunucu penceresinde hata var mı bakın. |

## macOS'ta kullanım

Komutlar aynıdır; yalnızca şu farklar vardır:

| Windows | macOS |
| --- | --- |
| `npm.cmd start` | `npm start` |
| `copy .env.example .env` | `cp .env.example .env` |
| `notepad .env` | `open -e .env` |
| `findstr version package.json` | `grep version package.json` |
| `Remove-Item package-lock.json` | `rm package-lock.json` |
| `baslat.bat` | `baslat.command` ya da menüden oluşturulan **Sanal Memleket** uygulaması ([Kolay yol (macOS)](#kolay-yol-macos-baslatcommand)) |
| Tarayıcıda yenileme: **Ctrl+F5** | **Cmd+Shift+R** |
| Ekran kaydı: **Win+Alt+R** | **Cmd+Shift+5** |

Node.js'i <https://nodejs.org> adresinden (macOS kurulum dosyası) ya da Homebrew ile kurabilirsiniz:
`brew install node`. Sunucu çalışırken Terminal penceresini kapatmayın; durdurmak için **Ctrl+C**.

TikTok LIVE Studio'nun macOS sürümü her ülkede bulunmayabilir. Mac'te sunucu ve
[Cloudflare Tunnel](INTERNET.md) çalışırken yayını başka bir bilgisayardaki LIVE Studio'dan,
tünel adresiyle yapabilirsiniz.
