# Değişiklik günlüğü

## 0.22.2 — 2026-12-14 · Canlı yayın, kayıt, panel ve başlatıcı düzeltmeleri

Salt okunur denetimde bulunan 32 sorun düzeltildi.

**Canlı yayın, kayıt ve sunucu**

- **Hediyeler iki kez sayılmaz:** Yayının ortasında oyun açılınca ya da internet gidip gelince
  TikTok'un topluca gönderdiği son dakikanın eski yorum ve hediyeleri artık işlenmez
  (`processInitialData: false`); fazladan ev ve elmas verilmez.
- **Node 22.9–22.11'de TikTok paketi bulunur:** Paket `require` ile açılamazsa `import` ile yüklenir.
- **TikTok hataları okunur:** Panelde `[object Object]` yerine hatanın açıklaması yazar. Yayın
  normal bitince "Yayın sona erdi" durumu korunur, saniyeler içinde "Bağlantı koptu"ya dönmez.
- **iPad tünel adresi takılmaz:** cloudflared aynı anda iki adres yazsa da (önce kendi sistem
  adresi) köyün adresi bulunur; panel "Tünel açılıyor…" yazısında kalmaz.
- **Bozuk köy kaydı yedekten açılır:** `koy.json` bozulursa boş köy yerine `data/yedekler/`'deki en
  yeni sağlam yedek açılır. Yedekler açılan dosyanın adıyla alınır (`gelistirme.json` →
  `gelistirme-YYYY-AA-GG.json`); test dosyası gerçek köyün yedeğini ezmez.
- **Yayın sayaçları kendiliğinden sıfırlanır:** "Yeni Yayın Başlat"a basmayı unutsanız da TikTok'ta
  yeni bir canlı yayın odasına bağlanınca ya da son yayından 12 saat sonra sayaçlar sıfırlanır.
  "Tekrar hoş geldin" mesajı yeniden çıkar, yayın özeti doğru süreyi gösterir. Aynı yayına
  yeniden bağlanmak sayaçları sıfırlamaz.
- **Bozuk sayı köyü silmez:** "Sonsuz" gibi geçersiz beğeni / elmas sayıları yok sayılır, tek olayda
  üst sınır var (100 000 beğeni, 10 000 000 elmas); tarla, hasat ve elmas sayıları boşalmaz.
- **Yarım bozuk kayıt çökertmez:** Elle düzenlenen kayıtta bina / köylü listesi ya da sayılar boş
  (`null`) yazılmışsa köy açılışta çökmez; o alan sağlam varsayılan değerle açılır.
- **Donmuş sekmeler sunucuyu şişirmez:** Veriyi okumayan canlı akış bağlantısı 1 MB birikince
  kapanır (sekme geri gelince kendiliğinden bağlanır); en çok 50 eşzamanlı bağlantı. Dosya okuma
  hatası sunucuyu düşürmez.
- **Pencereyi X ile kapatınca kayıt yapılır:** Kapanış koruması sunucu açılır açılmaz kurulur;
  Windows'ta pencerenin X'i, Mac'te Terminal penceresini kapatmak da köyü kaydeder. Port doluysa
  "Bu port zaten kullanılıyor" diye Türkçe açıklama çıkar.
- **Büyük istekte anlamlı uyarı:** Sınırı aşan istek bağlantı kopmadan "İstek çok büyük" cevabı alır.
- **Ortak görev ödülü yanmaz:** Köy en büyük boyutta ve tamamen doluyken 20 000 beğeni tamamlansa da
  ödül binası "yapıldı" sayılmaz; arsa boşalınca kurulur. Her beğenide "boş arsa yok" uyarısı çıkmaz.
- **Gecikmiş hafta kapanışı:** Otomatik hafta kapanışı açıksa ve oyun kapanış saatinde kapalıysa
  (ör. Pazar 20:30'da kapatılıp Pazartesi açıldıysa) hafta açılışta kapanır, muhtar seçilir.
- **Kısa adresler ayarları korur:** `/?saat=22`, `/?komutlar=hep` yönlendirmede silinmez; `/admin`
  (sonunda `/` olmadan) paneli açar.

**Yönetim paneli**

- **Simülasyon kendiliğinden durur:** "Canlı Yayın" moduna geçilince çalışan test simülasyonu ve
  hazır senaryo durur; gerçek köye arka planda sahte izleyici ve ev gitmez.
- **Canlı modda sahte isim yok:** Panel Canlı Yayın modunda açılınca listeye test isimleri eklenmez,
  kimse kendiliğinden seçilmez. Test isimleri yalnızca Test & Simülasyon / Tümü modunda eklenir.
- **Gerçek izleyiciler listede kalır:** Köyde evi ya da bu hafta elmas desteği olan izleyiciler 20
  dakika sessiz kalsalar da listede durur (🏠 evi var, 👋 şu an ekranda).
- **"Binalar" kutusu tam okunur:** Ev, bina, süs ve harita boyutu kesilmeden, gerekirse iki satırda.
- **Seçili izleyicinin evi görünür:** Kartta "2 katlı ev · mavi çatı", "3 ev · en büyüğü 2 katlı" ya
  da "Henüz evi yok" yazar. Evi olmayan izleyicide çatı rengi düğmeleri kilitlidir (yayına hata
  mesajı düşmez); izleyici seçili değilken ona bağlı düğmeler kilitlidir.
- **Olay günlüğü:** Filtre tiki kaldırılınca ekrandaki eski satırlar da gizlenir; canlı yayından gelen
  beğeniler en fazla 5 saniyede bir "❤️ Canlı yayından +N beğeni" olarak yazılır; sunucuya
  ulaşılamayan beğeni ve hediye "gönderdi" diye yazılmaz.
- **Önizleme küçültülebilir:** Telefon önizlemesinde **Gizle / Göster** düğmesi (tercih hatırlanır).
  Dar ekranda iPad tüneli açıkken karekod üstte kalır.
- **OBS'de onaylar çalışır:** Köyü sıfırlama, haftayı kapatma, yeni yayın, listeyi temizleme ve köy
  adı soruları tarayıcı penceresi yerine sayfanın içindeki küçük kutuyla sorulur.

**Yayın ekranı (overlay)**

- **"Bağlantı yok" uyarısı görünür:** TikTok'un üst çubuğunun altında kalmaz; köy tabelasının sağ
  üst köşesinde çıkar.
- **Özet ve afiş üst üste binmez:** Yayın özeti ya da kutlama afişi ekrandayken ipucu hapları ve
  komut tabelası geçici gizlenir.
- **Konuşma balonları tabelanın arkasına kaçmaz:** İsim ve balonlar köy tabelasının altı ile TikTok'un
  yorum alanının üstü arasında tutulur.
- **Tablette ilk açılış hizası:** Sahne genişliği önce güncellenir, yerleşim yeni ölçüyle hesaplanır.
- **Gece inşaatı:** İnşaat iskelesi sürerken yerde bitmiş evin pencere ışığı yanmaz.
- **Kartpostal:** Uzun köy adı tarihin üstüne binmez; çekim sırasında biri `!evim` yazmış olsa da
  kare bütün köyü gösterir; aynı saniyede kaydedilen timelapse karelerinin adları sıfır dolgulu sıra
  numarası alır (`-000`, `-001`), sıra karışmaz.
- **Yavaş internette hızlı açılış:** Google yazı tipi sayfayı bekletmez; önce sistem yazı tipiyle açılır.

**Başlatıcılar ve güncelleme**

- **ZIP güncellemesi yarıda kesilse de onarılır:** `package.json` (sürüm) en son yazılır; yarım kalan
  güncelleme "Güncelle" ile tamamlanır. İndirme 2 dakikada bitmezse açık bir uyarı çıkar.
- **Mac menüsünde "3 + Enter":** Seçimden sonra basılan Enter temizlenir; TikTok adı sorusu boş geçmez.
- **Başka program "köy açık" sanılmaz:** Başlatıcılar 3000 portundaki cevabın gerçekten köy verisi
  olduğuna bakar.
- **`.env` düzeltmeleri:** Kullanıcı adı iki kez yazılmışsa (Node gibi) sonuncusu okunur, ayar
  kaydedilince tek satıra iner; Windows başlatıcısı tek tırnakları (`'...'`) da temizler.

## 0.22.1 — 2026-12-13 · Mac'te "baslat.command açılmadı" uyarısı için çözüm

- **Sorun:** GitHub'dan **Download ZIP** ile indirilen klasörde `baslat.command`'a çift tıklayınca
  macOS *"Apple, baslat.command öğesinin kötü amaçlı yazılım içermediğini doğrulayamadı"* diyor ve
  açmıyordu. Belgelerdeki "sağ tıklayın → Aç" yolu macOS 15 (Sequoia) ve sonrasında artık çalışmıyor.
- **Belgeler:** README ve KURULUM.md'ye doğru adımlar yazıldı: uyarıda **Bitti** (Çöp Sepeti'ne
  taşımayın) → **Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç**; eski macOS'ta sağ tık →
  **Aç**; her sürümde Terminal'den tek komut (`xattr -dr com.apple.quarantine <klasör>`).
- **`baslat.command`:** Bir kez açıldıktan sonra oyun klasöründeki "internetten indirildi"
  işaretini kendisi kaldırır; macOS klasördeki diğer dosyalar için yeniden sormaz.

## 0.22.0 — 2026-12-13 · Mac'te çift tıklayarak başlatma ve uygulama simgesi

- **Yeni: `baslat.command`.** Windows'taki `baslat.bat` menüsünün Mac karşılığı. Finder'da çift
  tıklayınca Terminal açılır, aynı menü gelir: köyü iPad / tablet tüneliyle ya da yalnızca bu
  bilgisayarda başlatma, TikTok kullanıcı adını değiştirme, oyunu (ve paketleri) güncelleme.
  15 saniye içinde seçim yapılmazsa köy tünelle kendiliğinden başlar. TikTok adı boşsa ilk
  açılışta sorulur; ilk seferde paketler kurulur, yönetim paneli tarayıcıda açılır.
- **Masaüstüne uygulama simgesi:** Menüdeki **6**, Masaüstüne **Sanal Memleket** uygulaması
  oluşturur. Çift tıklayınca menü açılır; Dock'a sürüklenip sabitlenebilir.
- **Tünel programı:** cloudflared yoksa sorar; Homebrew varsa onunla, yoksa Cloudflare'in
  sayfasından oyun klasörüne indirerek kurar.
- **Güncelleme:** Git ile indirilmiş klasörde `git pull`, ZIP ile indirilmişte Git olmadan ZIP
  indirerek; yerel değişiklikleri sormadan silmez. Köy kaydı, `.env` ve `config/local.json`'a dokunulmaz.
- **ZIP güncellemesi** artık dosyaların "çalıştırılabilir" iznini korur; böylece ZIP ile kurulan
  Mac'lerde de `baslat.command` güncellemeden sonra çift tıklanabilir kalır.
- İlk açılışta macOS "Apple denetleyemiyor" derse: dosyaya sağ tıklayın → **Aç** (ayrıntı:
  KURULUM.md → Kolay yol (macOS)).

## 0.21.0 — 2026-12-13 · TikTok yorumları köye yansıyor, komutlar ekranda yazıyor

- **Sorun:** Canlı yayında izleyiciler yorum yazınca ("selam" dahil) köye köylü eklenmiyordu;
  beğeni ve hediyeler de kime ait olduğu bilinmediği için işlenmiyordu. Sebep: TikTok bağlantı
  paketinin 2.x sürümü izleyicinin kullanıcı adını başka bir alanda (`displayId`) gönderiyor,
  oyun ise eski alanı arıyordu; kimliği boş gelen her olay yok sayılıyordu.
- **Çözüm:** İzleyicinin kullanıcı adı yeni alandan okunur; yorum, beğeni ve hediye yeniden köye
  yansır. Eski köylülerin kaydı aynı kullanıcı adıyla eşleştiği için evler sahiplerini bulur.
- **Seri hediye düzeltmesi:** Seri gönderilen hediyeler (ör. art arda gül) seri bitmeden de
  işleniyor, aynı hediye birkaç kez sayılabiliyordu. Artık yalnızca seri bitince toplam işlenir.
- **Uyarı:** Paket ileride biçim değiştirirse siyah pencerede bir kez *"Kullanıcı kimliği okunamayan
  olay geldi"* yazar; sorun sessizce kalmaz.
- **Komutlar ekranda:** İpucu hapı artık komutu ne işe yaradığıyla yazar (ör. *"!evim · evine git"*)
  ve o ana uyan komutu öne alır: yeni köylü gelince `!kadın` / `!erkek`, ev yapılınca `!evim`, ev
  büyüyünce `!çatı`, muhtar seçilince `!isim`.
- **Komut tabelası:** Açılıştan 40 sn sonra ve sonra 4 dakikada bir, bütün yazılı komutlar
  açıklamalarıyla 12 saniye köyün üstünde görünür. Afiş ya da yayın özeti açıkken araya girmez.
  Kapatmak için overlay adresine `?komutlar=0`, sürekli göstermek için `?komutlar=hep` eklenir.

## 0.20.1 — 2026-12-13 · iPad / tablet yayınında köy telefonu tam kaplar

- **Sorun:** iPad'den ekran paylaşımıyla yayında izleyicinin telefonunda köy küçük bir kutu olarak
  görünüyordu; ekranın büyük kısmı siyah kalıyor, TikTok'un yorum alanı köyün altına denk gelmiyordu.
  Tablet yatay tutulunca yayın yatay gidiyor, dik tutulunca da köyün iki yanında siyah şeritler kalıyordu.
- **Dik tablette ekran dolar:** Köy artık tabletin ekranını kenardan kenara kaplar; iki yandaki
  siyah şeritler yerine köyün zemini, karı, tarlası uzanır. Başlık, ipuçları, bildirimler ve köyün
  kendisi yine ortada, telefonun gördüğü alanda durur; yorum alanının yüksekliği değişmez.
- **Yatay tablette uyarı:** Tablet yatay tutulursa köyün üstünde **"Tableti dik çevirin"** uyarısı
  çıkar. Tableti dik çevirip yön kilidini dik konumda açın; uyarı kendiliğinden kalkar.
- Bilgisayardan (LIVE Studio / OBS, 1080×1920) yayında görünüm değişmedi; kartpostal ve timelapse
  yine 1080×1920.

## 0.20.0 — 2026-12-13 · ZIP ile indirilen klasör Git olmadan güncellenir

- **Sorun:** Proje GitHub'dan **Download ZIP** ile indirildiyse `baslat.bat` menüsündeki güncelleme
  yalnızca "Git bulunamadı" yazıyordu; oyun hiç güncellenmiyor, köy eski sürümde kalıyordu.
- **Çözüm:** Klasörde `.git` yoksa güncelleme artık oyunun ZIP'ini GitHub'dan kendisi indirir ve
  dosyaları yerine yazar (`scripts/zip-guncelle.js`); Git kurmak gerekmiyor. Sonra paketler kurulur,
  **5** seçildiyse hepsi güncellenir. Pencerede eski ve yeni sürüm yazar.
- **Köy kaydı güvende:** `data/`, `.env` ve `config/local.json`'a dokunulmaz. ZIP önce tamamen
  indirilip denetlenir (CRC), sonra yazılır; yarım indirme dosyaları bozmaz. Bu klasördeki sürüm
  GitHub'dakinden yeniyse hiçbir şey yazılmaz.
- Git ile indirilmiş ama Git'i çalışmayan klasörde mesaj sadeleşti; bir tuşa basınca köy mevcut
  sürümle başlar.
- **Not:** 0.19.0 ve öncesinin `baslat.bat`'ı bunu bilmez. ZIP kullanıyorsanız bu sürümü bir kez
  elle indirin (KURULUM → Güncelleme); sonrakiler menüden yapılır.

## 0.19.0 — 2026-12-13 · `baslat.bat`'tan TikTok adı ve iPad / tablet için tünel

- **TikTok kullanıcı adı başlatıcıdan:** `baslat.bat` kullanıcı adı yazılmamışsa ilk açılışta
  sorar ve `.env` dosyasına kendisi yazar; `.env`'yi elle açmak gerekmiyor. `@ad`, `ad` ya da
  profil bağlantısı (`https://www.tiktok.com/@ad`) yazılabilir. Menünün üstünde kayıtlı hesap
  görünür, **3** ile değiştirilir.
- **iPad / tablet için tünel:** Menüde **1** (15 saniye beklenirse de bu) köyü bir Cloudflare
  tüneliyle başlatır: köy `https://….trycloudflare.com/overlay/` adresinden, aynı Wi-Fi şartı
  olmadan iPad'de açılır ve TikTok'un ekran paylaşımıyla (**CANLI → Mobil oyun**) yayına verilir.
  Tüneli sunucu kendisi açar ve kapatır (`TUNNEL=1`); kapanırsa yeniden dener.
- **Karekod:** Yönetim panelinde **📱 iPad / tablet bağlantısı** kartı adresi karekodla gösterir;
  iPad'in kamerasıyla okutmak yeterli. Adres ayrıca sunucu penceresinde yazar ve kopyalanabilir.
- **cloudflared kurulumu:** Kurulu değilse `baslat.bat` sorar ve onay verilirse `winget` ile kurar;
  kurulamazsa köy tünelsiz açılır. **2** köyü eskisi gibi yalnızca bu bilgisayarda başlatır.
- Güvenlik aynı: tünelden yalnızca köy açılır, yönetim paneli ve API kapalı (yeni
  `GET /api/tunnel` ucu da yalnızca bu bilgisayardan).
- Menü numaraları değişti: güncelleme artık **4** ve **5**, çıkış **6**.

## 0.18.8 — 2026-12-13 · Sürüm numarası kuralı

- **Sürüm kuralı:** Bundan sonra her güncellemede sürüm, bir önceki sürümden tam bir adım artıyor:
  - **PATCH** `1.2.3` → `1.2.4`: düzeltmeler ve küçük güncellemeler.
  - **MINOR** `1.2.3` → `1.3.0`: orta boy güncellemeler, yeni özellikler; PATCH `0`'a döner.
  - **MAJOR** `1.2.3` → `2.0.0`: büyük güncellemeler; MINOR ve PATCH `0`'a döner.
- Kural CONTRIBUTING.md (→ Sürüm kuralı), AGENTS.md, CLAUDE.md ve `docs/BAGLAM.md`'ye yazıldı.
- **Test:** `tests/docs.test.js` CHANGELOG'daki ardışık her sürümün bu üç adımdan biri olduğunu
  deniyor; numara atlanır ya da yanlış sıfırlanırsa `npm test` kırılır. Eski sürümlerin hepsi
  kurala uyuyor. Oyunda değişiklik yok.

## 0.18.7 — 2026-12-13 · Geliştirme bağlamı belgesi ve yeni oturum düzeni

- **Yeni belge [docs/BAGLAM.md](docs/BAGLAM.md):** Her özellik ya da yama yeni bir yapay zeka
  oturumuyla başladığı için depoyu baştan okumadan işe girilebilsin diye tek giriş noktası.
  İçinde güncel durum, işe göre hangi dosyanın okunacağı, mimari özeti, köy kaydının (`state`),
  snapshot'ın ve ayarların yapısı, overlay'in bölüm haritası (satır aralıklarıyla), öğrenilmiş
  teknik tuzaklar, bitirme listesi ve sürüm geçmişinin tek satırlık özeti var.
- **Belge testi:** `tests/docs.test.js` artık `docs/BAGLAM.md`'deki "Güncel sürüm" satırının
  `package.json` ile aynı olduğunu ve belgede adı geçen kod adlarının kodda bulunduğunu da
  deniyor; belge eskirse `npm test` kırılır.
- **Kurallar ve belgeler:** CLAUDE.md, AGENTS.md ve CONTRIBUTING.md yeni oturumda önce
  `docs/BAGLAM.md`'nin okunmasını ve her PR'da güncellenmesini istiyor. README'nin belge
  tablosuna BAGLAM ve geliştirme notları eklendi. `docs/GELISTIRME-NOTLARI.md`'deki "geliştirme
  askıda" notu kaldırıldı, fikir listesi güncellendi. Oyunda değişiklik yok.

## 0.18.6 — 2026-12-13 · `baslat.bat` ile tek tıkla güncelleme

- **Menü:** `baslat.bat`'a çift tıklayınca **[1] Köyü başlat**, **[2] Oyunu güncelle**,
  **[3] Oyunu ve tüm paketleri güncelle**, **[4] Çıkış** seçenekleri çıkıyor. Tuşa basılmazsa
  15 saniye sonra köy eskisi gibi kendiliğinden başlıyor.
- **Güncelleme:** **2** `git pull` + `npm install`, **3** buna ek olarak `npm update` (TikTok
  bağlantı paketi dahil) yapıyor; eski ve yeni sürüm numarasını yazıyor. CMD ya da PowerShell'e
  komut yazmak gerekmiyor.
- **Güvenli:** Güncelleme `baslat.bat`'ı değiştirse de pencere bozulmuyor (güncelleme dosyanın
  geçici bir kopyasından yapılıyor). `package-lock.json` çakışması kendiliğinden çözülüyor; elle
  değiştirilmiş dosyalar sorulmadan silinmiyor (`git stash` ile kenara konuyor). Köy açıkken
  güncelleme yapılmıyor; köy zaten açıksa **1** yalnızca paneli açıyor.
- **Test:** `tests/baslat.test.js` dosyayı metin olarak denetliyor (eksik etiket, blok içinde
  parantez, Türkçe karakter, CRLF). Dosya gerçek Windows'ta henüz denenmedi.
- Bu sürüme bir kez elle güncellemek gerekiyor ([docs/KURULUM.md](docs/KURULUM.md) → Güncelleme);
  sonraki güncellemeler menüden yapılır.

## 0.18.5 — 2026-12-13 · iPad'den ekran paylaşımıyla yayın

- **iPad / telefonda köy ekrana sığıyor:** iPad ve telefon tarayıcıları 1080 px'lik sahne yüzünden
  ekran genişliğini olduğundan büyük bildiriyordu; köy sağa kayıp alttan ve sağdan kesiliyordu
  (iPhone'da ekranın yaklaşık 2,5 katı). Sahne artık gerçek ekran ölçüsüyle sığdırılıyor
  (`fitStage`). Bilgisayardaki OBS / LIVE Studio görüntüsü değişmedi.
- **Aynı Wi-Fi'den açma:** `.env`'de `HOST=0.0.0.0` yazınca sunucu açılışta iPad'de açılacak
  `http://192.168.…:3000/overlay/` adresini yazıyor; tünel gerekmiyor.
- **Güvenlik:** Ağdaki başka bir cihaz `Host` başlığını `127.0.0.1` diye uydursa da yönetim paneline
  ve API'ye ulaşamıyor; sunucu önce bağlantının geldiği adrese bakıyor (`isRemote`). Aynı ağdan
  yalnızca köy açılır.
- **Tam ekran ve ekran kararmaması:** Safari'de **Ana Ekrana Ekle** ile açılan köy adres çubuğu
  olmadan tam ekran açılıyor; tarayıcı izin verirse (`https` adres) ekranın kararmaması isteniyor.
- **Kılavuz:** [docs/KURULUM.md](docs/KURULUM.md) → "iPad'den (ya da telefondan) ekran paylaşımıyla
  yayın" bölümü adım adım yazıldı; sorun giderme tablosuna iPad satırları eklendi.
- **Test:** Overlay testi iPad ve iPhone ekranında sahnenin taştığını yakalıyor; sunucu testi uydurma
  `Host` başlığını deniyor.

## 0.18.4 — 2026-12-11 · TikTok bağlantı paketi güncellendi

- **TikTok bağlantısı:** `tiktok-live-connector` paketi 2.5.0 → 2.6.0 sürümüne güncellendi
  (`package-lock.json`). Kodda değişiklik yok; bütün testler geçiyor.
- Güncellemek için: sunucuyu kapatın, `git pull` ve `npm.cmd install` çalıştırın
  ([docs/KURULUM.md](docs/KURULUM.md) → Güncelleme).

## 0.18.3 — 2026-12-09 · Yenilenen yayın masası ve sıcak köy sahnesi arayüzü

- **Yönetim paneli ("Anadolu Yayın Masası"):** Sıcak ceviz-pirinç tonlarında, göz yormayan stüdyo
  tasarımına geçildi. Üst çubuğa sabitlenen çalışma modu seçici (**Canlı Yayın**, **Test &
  Simülasyon**, **Tümü**) canlı yayın kontrollerini test araçlarından ayırır; seçilen mod
  tarayıcıda saklanır. Köy durumu kartı okunaklı KPI kutuları ve hizalı sayaçlarla yenilendi.
- **Overlay HUD ("Köy Tabelası"):** Soğuk lacivert cam ve neon mor/pembe geçişler kaldırılıp köyün
  doğal dokusuyla uyumlu sıcak ceviz, pişmiş toprak, buğday altını ve çini turkuazı paletine
  geçildi. Gece modunda (`body.night`) kartlar fener sıcaklığına bürünür; 1080×1920 güvenli alan
  (y = 200–1300) ve kalabalık sınırları korundu.
- **Kartpostal uyumu:** İndirilen 1080×1920 kartpostalların üst şeridi yeni sıcak ceviz ve altın
  HUD paletiyle eşitlendi.

## 0.18.2 — 2026-12-03 · Tarla üç kat daha hızlı yenileniyor

- **Başak resmi:** Tarladaki bütün başak öbekleri aynı biçimde olduğu için bir öbek artık bir kez
  küçük bir resme çiziliyor ve tarlaya yalnızca kopyalanıyor. Eskiden ekin her büyüdüğünde
  (50 beğenide bir) binlerce eğri ve elips baştan çiziliyordu.
- Tarlanın yeniden çizimi gerçek tarayıcıda ölçüldü: yaklaşık 10 ms → 3,5 ms. İşlemcisi 4 kat
  yavaş bir bilgisayar benzetiminde yaklaşık 41 ms → 14 ms; beğeni yağarken en yavaş karelerin
  süresi 68 ms'den 25 ms civarına indi. Zayıf bilgisayarda kalan tek tük takılma da hafifledi.
- Görünüm aynı: eski ve yeni tarla piksel piksel karşılaştırıldı; 1080×1920'de fark yok,
  küçültülmüş önizlemede yalnızca yarım piksellik kenar farkı var.

## 0.18.1 — 2026-12-03 · Beğeni yağarken tarla takılmıyor

- **Tarla takılması düzeltildi:** Alttaki tarla önbellekli çiziliyordu ama ekin oranı her
  beğenide biraz değiştiği için önbellek her beğeni olayında bozuluyor, binlerce başak baştan
  çiziliyordu. Yoğun beğenide overlay takılıyordu. Artık tarla yalnızca başak gözle görülür
  kadar uzayınca (20 kademe, varsayılan ayarla 50 beğenide bir) yeniden çiziliyor.
- Saniyede 10 beğeni olayında (gerçek tarayıcıda ölçüldü) kare süresi: medyan 3,6 → 2,0 ms,
  en yavaş %5'lik dilim 20,6 → 4,0 ms. İşlemcisi 4 kat yavaş bir bilgisayar benzetiminde
  medyan 60 → 11,5 ms. Görünüm değişmedi.

## 0.18.0 — 2026-12-03 · Güncel belgeler, belge uyum testi ve yeni ekran görüntüleri

- **Yeni ekran görüntüleri:** README'deki görüntüler 0.5.0'dan kalmaydı. Güncel görünümle
  (gölgeler, ortak görev çubuğu, düğün bayrakları) yenilendi. Artık `npm run ekran-goruntuleri`
  geçici bir örnek köy kurup ikisini de yeniden üretir; gerçek köye dokunmaz.
- **Belge uyum testi (`tests/docs.test.js`):** `npm test` artık belgelerin kodla uyumunu da
  dener: sürüm numarası `package.json`, `package-lock.json` ve CHANGELOG'da aynı mı; her API
  ucu, olay, overlay adres parametresi ve test dosyası belgede yazıyor mu; belgede adı geçen
  fonksiyonlar kodda hâlâ var mı. İlk çalıştırmada 5 eski / eksik bilgi buldu, hepsi düzeltildi.
- **Belgeler güncellendi:**
  - README: yeni görsel özellikler, `!neredeyim`, büyük binada havai fişek, isimlerin güncel
    öncelik sırası, eksik ayarlar (`chat.findCommands`, `chat.renameCommand`, `village.maxDecor`,
    `likes`, `dugun.durationSeconds`), proje yapısı ve yol haritası.
  - `docs/MIMARI.md`: `/overlay/poll` API tablosunda, kayıt ve belge testleri test tablosunda.
    Kaldırılmış `shadowUnder` yerine `sunShadow` yazıldı. Tünelden açık uçlar API bölümünde.
  - `overlay/app.js` başındaki açıklamaya `?sessiz=1` ve `?kamera=sabit` eklendi.
- **Kurallar:** CONTRIBUTING, AGENTS ve CLAUDE'a şunlar eklendi:
  - `package-lock.json` sürümü de artırılır.
  - PR'dan önce `main` birleştirilir; aynı anda açık PR'lar aynı sürüm numarasını almaz.
  - Yeni görsel özellik README'ye yazılır; görünüm değişince ekran görüntüleri yenilenir.
  - Geçen PR otomatik birleştiği için yarım iş taslak PR olarak açılır.
- **`baslat.bat`:** Node.js 22.9'dan eskiyse anlaşılır bir uyarı verip durur. Önceden sunucu
  `bad option: --env-file-if-exists` hatasıyla kapanıyordu.

## 0.17.1 — 2026-12-03 · Overlay kontrolü GitHub'da gerçekten çalışıyor

- **Overlay kontrolü artık atlanmıyor:** GitHub'daki PR kontrolleri Playwright'ı ve Chromium'u
  kurmadığı için `npm run test:overlay` kendini atlayıp başarılı sayılıyordu; overlay'deki bir
  hata PR'ı durdurmuyordu. İş akışına Playwright ve Chromium kurulumu eklendi.
- GitHub Actions'ta (`CI=true`) Playwright ya da Chromium bulunamazsa test artık başarısız olur.
  Kendi bilgisayarınızda eskisi gibi uyarı yazıp atlanır.

## 0.17.0 — 2026-12-03 · Hayvanlar, mevsim ayrıntıları, düğün süsleri ve canlı HUD

- **Köylü hareketleri:** Yürürken kollar sallanır. Ekranın üst tarafına yürüyen köylü arkadan
  görünür (yüz yerine saç). Tarladaki köylü çapa, çeşmedeki köylü testi tutar; yaşlılar bastonlu.
- **Hayvanlar:** Ev sayısı arttıkça köyde kedi, köpek, kaz ve inek dolaşır (en fazla 7). Hangi
  hayvanın geleceği sabit sıradadır. Hayvanlar yalnızca görseldir, köy kaydına girmez.
- **Mevsim ayrıntıları:** İlkbahar ve yaz gündüzleri açık havada kelebekler uçuşur. Sonbaharda
  ekranın üstünden yapraklar süzülür. Kışın meydanın yanında kardan adam durur ve köylüler karda
  birkaç saniyede kaybolan ayak izi bırakır.
- **Düğün süsleri:** Halay alanının çevresine direklere gerilmiş renkli üçgen bayraklar. Halayın
  önünde davul ve zurna çalan iki köylü.
- **Hediyeye göre efekt:** Efekt hediyenin büyüklüğüne göre hep aynıdır (şans yok): süs hediyesinde
  süsün yerinde küçük parıltı, binada konfeti, büyük binada (meydan, köprü, düğün salonu, değirmen,
  okul, hamam) ve konağa yükseltmede ek olarak üç havai fişek. Ekran yanıp sönmez.
- **Canlı HUD:** Hedef, hasat ve görev sayısı değişince kısa bir zıplama yapar. Dolu çubuklarda
  yavaşça kayan bir parıltı var. Üst kartta mevsime uygun ince bir renk şeridi ve camda hafif renk
  (ilkbahar pembe, yaz yeşil, sonbahar turuncu, kış buz mavisi). Sistemde "hareketi azalt" açıksa
  zıplama ve parıltı çalışmaz.
- **Kamera nefesi:** Birkaç saniye olay gelmezse kamera köyün ortasına doğru çok yavaş yaklaşıp
  uzaklaşır (en çok %1,8). Bir olay gelince yumuşakça durur; düğünde ve `!evim` / `!ben`
  yakınlaştırmasında çalışmaz. İstemeyenler adrese `?kamera=sabit` yazar.

## 0.16.1 — 2026-12-03 · Otomatik birleştirme PR eşleştirmesi

- Otomatik birleştirme iş akışı, GitHub'ın `workflow_run` olayında PR listesi boş olduğunda da
  test edilen commit SHA'sı üzerinden açık PR'ı bulur.
- Aynı depoda, aynı commit ile `main` dalına açılmış PR bulunduğunda otomatik birleştirme isteği
  oluşturulur; PR bulunamazsa iş akışı bunu açıkça bildirir.

## 0.16.0 — 2026-12-03 · PR kontrolleri ve otomatik birleştirme

- **Otomatik PR kontrolleri:** GitHub Actions, PR'larda `npm test` ve overlay kontrolünü çalıştırır.
- **Başarılı kontrollerden sonra otomatik birleştirme:** Aynı depodaki PR'lar squash yöntemiyle
  otomatik birleştirmeye alınır. Dış depolardan gelen PR'lar otomatik birleştirilmez.
- Bu özellik için GitHub deposunda auto-merge seçeneğinin ve `main` dalında zorunlu kontrolün
  ayrıca etkinleştirilmesi gerekir.

## 0.15.0 — 2026-12-03 · Köy süsleri, kiremitler ve inşaat animasyonu

- **Köy süsleri:** Evlerin yarısında kapının üstünde nazar boncuğu. Bazı evlerde kapı yanında
  kırmızı biber dizisi, üst kat penceresinden sarkan kilim, yan tarafta çamaşır ipi ya da
  mahyada leylek yuvası (kışın leylek göç etmiş, yuva boş). Süs ev numarasından sabit seçilir;
  her açılışta aynı evde aynı süs durur (rastgele ödül değildir).
- **Kiremitler:** Beşik çatılarda saçağa paralel kiremit sıraları (karlı kısımda yok).
- **İnşaat animasyonu:** Yeni bina önce yaklaşık bir saniyelik bir inşaat gösterir: iskele
  yükselir, içinde duvarlar örülür, dipte toz kalkar. Ardından bina zıplayarak belirir ve
  parıltı çıkar. Ev büyütme ve çatı rengi değişikliği eskisi gibi doğrudan zıplar.

## 0.14.0 — 2026-12-03 · Zemin, su, yağmur ve kış ayrıntıları

- **Kış zemini:** Karda ok (˅) gibi görünen çimen işaretleri yerine yassı kar tümsekleri.
- **Yumuşak ızgara:** Adanın kareli deseni yarı saydam; ızgara hissi kalıyor ama göze batmıyor.
- **Yollar:** Toprak yollarda tekerlek izleri ve çakıllar, meydan çevresinde arnavut kaldırımı.
  Evlerin kapısından yola kısa toprak patikalar (kışın karla kaplı, görünmez).
- **Bina dibi gölgesi:** Duvarların yere değdiği ön kenarlarda yumuşak koyuluk; binalar yere oturuyor.
- **Su:** Köprü altındaki derede kıyı taşları, derin orta kısım, akıntıyla kayan parıltılar ve kıyı
  köpüğü. Kışın dere ve çeşme donar (buz çatlakları, buz sarkıtları; çeşme fışkırmaz).
- **Yağmur:** Boş karelerde su birikintileri ve düşen damlaların halkaları.
- **Vinyet:** Gündüz ekran kenarları hafifçe kararır, göz köye çekilir (saydam arka planda yok).

## 0.13.0 — 2026-12-03 · Güneşe göre gölgeler, canlı gece, ada kenarı ve ev seviyeleri

- **Güneşe göre gölgeler:** Binaların ve ağaçların gölgesi saate göre döner ve boyu değişir:
  sabah sağ öne, öğlen kısa ve tam öne, akşam uzun ve sol öne düşer. Üst üste binen gölgeler
  tek parça boyanır, koyu leke yapmaz.
- **Gece:** Köyün ortası soğuk ay ışığıyla hafifçe aydınlanır, ekranın kenarları kararır.
  Çatı mahyaları ay ışığında ince bir çizgiyle seçilir. Meydan ve köprü fenerleri, kahvehane,
  düğün salonu ve ışığı yanan evler yere sıcak ışık düşürür. Duman gece pencere ışığını alır.
- **Ada kenarı:** Düz kahverengi şerit yerine çimen saçağı, kökler, koyu toprak, kil ve
  taşlı alt katman. Kışın kenar karlıdır.
- **Ev seviyeleri:** 1. seviye kerpiç ev (toprak sıva, saman izleri, ahşap lentolar),
  2. seviye taş ev (taş örgülü zemin kat, sıvalı üst kat), 3. seviye cumbalı konak (ahşap çatkılı
  üst kat, payandalı cumba, bahçe). Evini büyüten izleyici farkı bir bakışta görür.
  Çatı rengi (`!çatı`) her seviyede korunur.

## 0.12.0 — 2026-12-03 · Daha akıcı overlay (bina ve tarla önbelleği)

- **Bina önbelleği:** Her binanın durağan kısmı (duvar, çatı, pencere, kontur) bir kez ayrı bir
  resme çizilip her karede yalnızca kopyalanıyor. Duman, bayrak, değirmen pervanesi, saat kulesinin
  akrep ve yelkovanı, fırın koru, düğün salonunun kalbi ve ışık hâleleri her karede canlı çiziliyor.
  Işık, mevsim, ev seviyesi ya da çatı rengi değişince o binanın resmi kendiliğinden yenileniyor.
  Kamera bir eve yaklaşırken ve yeni bina doğarken binalar önbelleksiz (net) çiziliyor.
- **Tarla önbelleği:** Alttaki tarlanın binlerce başağı her karede yeniden çizilmiyor; rüzgârda
  ince şeritler hâlinde dalgalanıyor.
- 150 binalık bir köyde bir karenin çizimi ortalama 8 ms'den 2 ms civarına indi. Bu, yeni görsel
  detaylar eklemek için pay bırakıyor ve zayıf bilgisayarlarda OBS'i rahatlatıyor.
- Sorun olursa overlay adresine `?onbellek=0` eklenerek bina önbelleği kapatılabilir.

## 0.11.0 — 2026-12-03 · Daha okunur ve sıcak köy görünümü

- **Köylü boyu:** Köylüler artık evler kadar büyük değil, evlerin yaklaşık üçte ikisi boyunda.
  Köy orantılı görünüyor; yazan kişiyi gösteren halka ve ok aynen duruyor.
- **Bina konturu:** Binaların, çatıların ve kulelerin dış hattına ince koyu bir çizgi eklendi.
  Yan yana sıkışık duran evler birbirinden ayrılıyor, gece de seçiliyor.
- **Daha yakın kamera:** Köy ekranda daha büyük çiziliyor. Adanın yalnızca boş çimen olan sol ve
  sağ ucu ekranın dışına taşabilir; uçlarda bina varsa ada kırpılmaz, köylüler de ekran dışında durmaz.
- **Yorum alanı sönük:** TikTok yorumlarının çıktığı alt kısımdaki (1300 px altı) tarla
  yumuşakça koyulaştırıldı; yorumlar daha rahat okunur. Saydam arka planda yalnızca tarla koyulaşır.
- **Altın saat:** Sabah ve akşamüstü artık belirgin: sahne pembe-turuncu tona bürünür, güneşin
  olduğu köşeden (sabah sol, akşam sağ) sıcak ışık gelir ve binaların gölgesi uzar.

## 0.10.2 — 2026-12-03 · Telefonda / tünelde overlay'in boş kalması

- Cloudflare Tunnel üzerinden telefonda açılan overlay köyü çizmiyordu: canlı olay akışı
  (`/events`) tünelde ara bellekte tutulup telefona ulaşmıyordu.
- Akış artık sıkıştırılmasın ve beklemeden iletilsin diye `Cache-Control: no-transform`,
  `X-Accel-Buffering: no` başlıkları ve başta kısa bir dolgu satırı gönderiliyor.
- Yedek yol: overlay 6 saniye içinde akıştan hiç veri alamazsa saniyede bir
  `/overlay/poll` ile durumu ve kaçırdığı olayları sorar. Bu uç yalnızca okuma yapar ve
  internetten açıktır (overlay'in gördüğünden fazlasını vermez).

## 0.10.1 — 2026-12-03 · Kış ve gece ışık patlaması düzeltmesi

- **Yumuşak ışık hâlesi (`screen`):** Gece pencereler, meydan fenerleri ve bina tanıtım ışığı
  üst üste bindiğinde binaları bembeyaz patlatan toplamsal (`lighter`) ışık yerine yumuşak
  `screen` harmanlama ve daha sıcak/dar hâleler kullanıldı; saat kulesi ve çatı hatları gece de net görünür.
- **Kış gecesi tonu:** Kış mevsiminde karın gece aşırı açık mavi kalması giderildi; gece karı
  sakin lacivert-gri tona çekildi.
- **Ateş böcekleri:** Kış mevsiminde ve yağmur/kar yağışında kar üstünde beyaz leke gibi görünen
  ateş böcekleri kapatıldı.

## 0.10.0 — 2026-12-03 · Panelde yapı istatistikleri ve istenen yapıyı yaptırma

- **Yapı istatistikleri:** Yönetim panelindeki **Köy durumu** bölümüne tüm yapıların ve süslerin
  tek tek sayıları eklendi (ev ve hane sayısı, kahvehane, çeşme, fırın, köy meydanı, köprü,
  düğün salonu, yel değirmeni, köy okulu, hamam, ağaç, çit, tavuk).
- **İstenen yapıyı yaptır:** Panelden seçili izleyiciye, **Köy adına** (canlı yayında sahte
  izleyici adı çıkmaması için) ya da **rastgele bir test botuna** istediğiniz yapıyı (kahvehane,
  köprü, düğün salonu, çeşme, fırın, ev vb.) veya süsü tek tıkla (×1 / ×3 / ×5 / ×10) yaptırabilirsiniz.
  Haftalık sıralamaya ve muhtarlığa elmas eklemez; tekil yapılar (köy meydanı) ikinci kez yapılmaz;
  TikTok bağlıyken "Rastgele bot" seçilirse panelde uyarı görünür.
- Yeni yerel API ucu (internetten kapalı): `POST /api/building/give`.

## 0.9.1 — 2026-12-03 · Türkçe büyük/küçük harf komut düzeltmesi ve net kartpostal

- **Komut ve renk eşleştirme düzeltmesi:** Telefonda büyük harfle ya da Türkçe karakter olmadan
  yazılan `!CATI mor`, `!EVIM`, `!NEREDEYIM`, `!ISIM Yeni Ad`, `!KADIN 2`, `!Kız`, `!çatı SARI`
  gibi komutlar artık sorunsuz tanınır; ekranda gösterilen yorum metni ve yeni köy adı olduğu gibi korunur.
- **Tam çözünürlüklü kartpostal / timelapse:** Yönetim panelindeki küçük telefon önizlemesinden
  alınan kartpostallar artık düşük ölçekli önizleme tuvalinden değil, doğrudan **1080×1920** tam
  çözünürlükte çizilerek kaydedilir.

## 0.9.0 — 2026-12-03 · TikTok durum göstergesi, hoş geldin, çatı rengi ve kartpostal

- **Panelde TikTok bağlantı göstergesi:** Yönetim panelinin üst çubuğunda TikTok bağlantısının
  durumu (Bağlı, Bağlanıyor / Yeniden bağlanıyor, Yayın bitti, Simülatör modu veya paket eksik)
  canlı olarak görünür; terminale bakmaya gerek kalmaz.
- **Geri dönen ev sahibine karşılama:** Önceki yayınlarda evi ya da binası olan bir izleyici yeni
  yayında ilk kez yorum yazdığında overlay'de bir kez *"Hoş geldin! Evin/Konağın seni bekliyordu"*
  bildirimi çıkar.
- **Ev çatı rengi (`!çatı`):** Evi olan izleyiciler sohbete `!çatı mavi`, `!çatı kırmızı`,
  `!çatı yeşil`, `!çatı turuncu`, `!çatı mor`, `!çatı pembe`, `!çatı sarı`, `!çatı siyah`
  (veya `!çatı varsayılan`) yazarak evlerinin çatısını boyayabilir; panelden de değiştirilebilir.
- **Köy kartpostalı ve timelapse kare kaydı:** Panelde önizlemenin altından tek tıkla 1080×1920
  PNG **kartpostal** indirilebilir veya `data/kartpostallar/` klasörüne **timelapse karesi**
  kaydedilebilir; isteğe bağlı olarak her 1–15 dakikada bir otomatik kare alınabilir.
- Yeni yerel API uçları (internetten kapalı): `GET /api/tiktok`, `GET /api/postcards`,
  `POST /api/house/roof`, `POST /api/postcard/save`.

## 0.8.4 — 2026-12-03 · Kayıt düzeltmeleri

- Windows'ta köy dosyası kilitliyse kayıt artık hemen arka arkaya değil, 50, 100 ve 200 ms
  arayla yeniden denenir; kısa süren kilitlerde kopyalamaya gerek kalmadan güvenli (atomik) yazılır.
- Sunucu kapanırken son kayıt yapılamazsa kapanış hata vermeden tamamlanır; bir önceki kayıt
  diskte kalır ve durum günlüğe yazılır.
- `docs/MIMARI.md`: kayıt modülünün kilit durumundaki davranışı belgelendi.

## 0.8.3 — 2026-12-03 · Yayın kararlılığı ve küçük düzeltmeler

- **Sunucu kararlılığı:** Tünelden ya da dışarıdan gelen bozuk URL istekleri sunucuyu çökertmek
  yerine 400 döner; kopan bir overlay/panel bağlantısı diğer açık ekranlara olay gitmesini engellemez
  ve sunucu kapanırken açık bağlantılar temizce sonlandırılır.
- **Windows kayıt güvenliği:** Antivirüs veya eşitleme araçlarının dosyayı anlık kilitlemesi
  durumunda kayıt işlemi tekrar denenir ve hata sunucuyu kapatmaz.
- **TikTok olay koruması:** Beklenmedik ya da eksik TikTok olayları canlı yayını durdurmak yerine
  günlüğe yazılır.
- **Uzun yayın performansı:** Overlay'de süresi dolan isim ve animasyon kayıtları temizlenir;
  saatler süren kalabalık yayınlarda bellek ve işlemci kullanımı büyümez.
- **Panel ve komut düzeltmeleri:** `!kadın` / `!erkek` sonrası yönetim panelindeki izleyici
  listesindeki rozet anında güncellenir; katılım kelimesi açıkken `!ben` yazan yeni köylü oturum
  sayacına eklenir; yüksek beğeni sayıları tek adımda hesaplanır; `baslat.bat` `.env` içindeki
  `PORT` değerindeki tırnak ve boşlukları temizler.

## Belgeler — 2026-12-03 · Geliştiriciler için

- [CONTRIBUTING.md](CONTRIBUTING.md): geliştirme ortamı, testler, değişmemesi gereken kurallar
  (şans mekaniği yok, panel/API internete kapalı, kayıt uyumu, güvenli alan, kalabalık sınırları),
  dil, sürüm ve PR düzeni.
- [AGENTS.md](AGENTS.md) ve `CLAUDE.md`: yapay zeka kod asistanları için kısa talimatlar.
- [docs/MIMARI.md](docs/MIMARI.md): overlay'in nasıl çalıştığı (izometrik çizim, ışık, mevsim,
  köylüler, yazılar, kamera, ses), yeni bina / komut / görünüm ayarı ekleme adımları ve test listesi güncellendi.

## Belgeler — 2026-12-03

- [Kurulum kılavuzu](docs/KURULUM.md) genişletildi: deneme köyü (`DATA_FILE`), telefondan deneme
  yayını, yeni hesaplarda canlı yayın izni ve telefondan ekran paylaşımı, LIVE Studio'nun yerel
  adresi reddetmesi (Cloudflare Tunnel / pencere yakalama), her yayın öncesi kontrol listesi,
  sürüm kontrolü, `git pull` sırasında `package-lock.json` hatası, iki bilgisayar arasında köy taşıma,
  yeni sorun giderme satırları ve macOS farkları tablosu.

## 0.8.2 — 2026-11-28 · İnternete açma

- [Overlay'i internete açma](docs/INTERNET.md) kılavuzu: TikTok LIVE Studio yerel adresi kabul
  etmezse Cloudflare Tunnel ile `https://` adres (hızlı deneme ya da kendi alan adınızla).
- Güvenlik: tünelden / ters vekilden gelen istekler yalnızca overlay'i (`/overlay/`, `/events`)
  görebilir; yönetim paneli ve API'ye 403 döner.
- `.env` içindeki `PORT` değerinde boşluk ve tırnaklar yok sayılır; geçersizse açık bir hata verilir.

## 0.8.1 — 2026-11-28 · Kalabalıkta sade görünüm

- Köylü isimleri artık 60 sn değil, yazdıktan sonra 10 sn görünür; aynı anda en fazla 5 isim
  (en son yazanlar). Konuşma balonu en fazla 2, yeni bina sahibinin adı 8 sn.
- Yazan kişinin köylüsünün altında parlayan halka ve başının üstünde zıplayan ok (en son 5 kişi).
- **`!ben`** (ya da `!neredeyim`): kamera yazan kişinin köylüsüne yaklaşır ve onu takip eder.
- Köylüler biraz büyütüldü.
- Overlay'deki yardım baloncuğu `!evim`, `!ben`, `!kadın · !erkek` arasında döner.

## 0.8.0 — 2026-11-28 · Yayıncı hediyesi ve köylü modelleri

- **Yayıncı hediyesi:** Panelden seçili izleyiciye (canlı yayından gelenler dahil) ödeme olmadan
  ev verme ya da evini büyütme. Overlay'de "Yayıncıdan hediye" bildirimi çıkar; haftalık sıralamaya
  ve muhtarlığa elmas eklenmez.
- **Kadın / erkek:** İzleyiciler `!kadın` / `!erkek` (ya da `!kız` / `!adam`) yazarak köylüsünü değiştirir;
  numara eklerse modeli seçer (`!kadın 3`). Panelden de değiştirilebilir. Seçim kayıtta saklanır.
- **12 köylü modeli:** Erkek: kasketli amca (bıyık, yelek), genç, dede (ak sakal), bereli, sakallı, şapkalı.
  Kadın: yazmalı (önlük), uzun saçlı, topuzlu, örgülü, kısa saçlı, nine. Kadınlar etek/elbiseyle çizilir;
  köylülerin yüzü (gözler) eklendi, boyları biraz büyüdü.
- Overlay'deki son yardım baloncuğu sırayla `!evim` ve `!kadın · !erkek` komutlarını hatırlatır.
- Yeni uçlar: `POST /api/house/give`, `POST /api/villager/look`.

## 0.7.0 — 2026-11-28 · Ev seviyeleri, !evim, mevsimler, ses ve yayın özeti

- **`!evim`:** Yorumda `!evim` yazan izleyicinin evine kamera yaklaşır, ev parlar ve adı görünür.
  Evi yoksa nasıl ev yaptıracağını söyleyen bir bildirim çıkar.
- **Ev seviyeleri:** Evi olan izleyicinin orta hediyesi yeni ev yerine evini büyütür:
  2 katlı ev, sonra balkonlu ve bahçeli konak. Her kat bir hane sayılır (hedefler hane sayısıyla ilerler).
- **Haftalık ortak görev:** Tüm beğeniler birlikte bir çubuğu doldurur (varsayılan 20.000);
  dolunca köye sırayla yel değirmeni, okul ve hamam yapılır. Başlıkta üçüncü çubuk olarak görünür.
- **Mevsimler ve hava:** İlkbahar (çiçekler, pembe ağaçlar), yaz, sonbahar (sarı-turuncu ağaçlar,
  yapraklar), kış (kar, karlı çatılar, yapraksız ağaçlar). Yağmur ve kar yağışı. Panelden ya da takvime göre.
- **Köylülerin işi:** Saate göre tarla, çeşme, meydan, akşam kahvehane, gece evinin önü.
- **Ses:** Katılma, süs, bina, ev büyütme, hedef, hasat sesleri ve düğünde davul-zurna;
  tarayıcıda üretilir. Panelden açılıp kapanır, ses seviyesi ayarlanır. Panel önizlemesi sessizdir.
- **Yayın sonu özeti:** Süre, yeni köylü, yorum, beğeni, hediye, yeni bina, büyüyen ev,
  hane ve en büyük 3 destekçi. Panelden ya da TikTok yayını bitince kendiliğinden gösterilir.
- Yeni binalar: yel değirmeni (dönen pervane), köy okulu (bayrak, zil kulesi), hamam (kubbeler, buhar).
- Panele yeni senaryolar: ortak görevi tamamla, bir evi konağa çevir, `!evim` yazdır.

## 0.6.0 — 2026-11-28 · Panelden gece-gündüz ayarı

- Yönetim panelinde **Görünüm: gece-gündüz** bölümü: gerçek saat, sabit saat (sabah, öğle,
  akşamüstü, gece hazır ayarları ve kaydırıcı) ya da hızlı döngü (bir gün 1–60 dakikada geçer).
- Gece karanlığı ayarı: gece telefonda çok koyu görünürse azaltılır; pencereler ve fenerler yine yanar.
- Bulut gölgesi, baca dumanı, ateş böcekleri ve rüzgâr efektleri tek tek açılıp kapanır.
- Ayarlar tüm açık overlay'lere (OBS / LIVE Studio dahil) anında uygulanır ve köy kaydında saklanır.
- Yeni uç: `POST /api/view/set`.

## 0.5.0 — 2026-11-28 · Modern görünüm

- Köy izometrik (2.5D) çiziliyor: emoji yerine kodla çizilmiş evler, çeşme, fırın, kahvehane,
  saat kuleli meydan, köprü ve düğün salonu; ağaç, çit ve tavuklar; yürüyen köylüler.
- Kamera köyün dolu kısmına odaklanır, köy büyüdükçe uzaklaşır.
- Gece-gündüz döngüsü bilgisayarın saatine göre: gece pencereler ve fenerler yanar,
  ateş böcekleri uçar. Denemek için `?saat=22` veya `?saat=dongu`.
- Hareketli ayrıntılar: baca dumanı, sallanan ağaçlar ve başaklar, akan çeşme ve dere,
  dalgalanan bayrak, bulut gölgeleri, konfeti.
- Düğünde köy kararır, halay alanı ve oyuncular öne çıkar; halay başı kırmızı mendil sallar.
- Modern arayüz: cam efektli başlık, bildirimler ve etiketler; Nunito yazı tipi.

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
