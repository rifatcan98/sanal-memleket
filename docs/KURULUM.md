# Kurulum ve kullanım kılavuzu

Bu kılavuz Windows içindir ve hiç kurulum yapılmamış bir bilgisayarı varsayar.
macOS/Linux'ta `npm.cmd` yerine `npm`, `copy` yerine `cp` yazmanız yeterli.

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

Proje klasöründeki **`baslat.bat`** dosyasına çift tıklayın. İlk seferde paketleri kurar,
`.env` dosyasını oluşturur, sunucuyu başlatır ve yönetim panelini tarayıcıda açar.
Pencereyi kapatınca sunucu durur.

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

## 6. Overlay'i yayına ekleme

### TikTok LIVE Studio

1. Bir sahne açın ve yeni kaynak ekleyin; kaynak türü olarak **Link / Tarayıcı** seçin
   (menü adları sürüme göre değişebilir).
2. Adres: `http://127.0.0.1:3000/overlay/`
3. Boyut: **1080 × 1920**, yayın yönü **dikey**.
4. Kaynağı sahnenin tamamını kaplayacak şekilde yerleştirin.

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

1. `baslat.bat` ile (veya `npm.cmd start`) sunucuyu başlatın.
2. TikTok LIVE Studio / OBS'i açın, overlay kaynağının göründüğünü kontrol edin.
3. Yönetim panelini ayrı bir sekmede açık tutun.
4. Yayına girin; sunucu penceresinde "yayınına bağlanıldı" yazısını görün.
5. Haftanın son yayınında panelden **Haftayı kapat**'a basın; en büyük destekçi muhtar olur.
   (Otomatik kapatma için `config/local.json` içinde `weeklyClose` ayarını açabilirsiniz.)
6. Yayın bitince sunucu penceresinde **Ctrl+C**; köy otomatik kaydedilir.

## 8. Güncelleme

```powershell
cd $HOME\sanal-memleket
git pull
npm.cmd install
npm.cmd start
```

Tarayıcıda ve TikTok LIVE Studio'da overlay'i yenileyin (tarayıcıda **Ctrl+F5**). Köy kaydınız
(`data/` klasörü) güncellemeden etkilenmez.

## 9. Köy kaydı ve yedekler

| Dosya | İçerik |
| --- | --- |
| `data/koy.json` | Köyün güncel hali (binalar, muhtar, haftalık destekçiler…) |
| `data/yedekler/koy-YYYY-AA-GG.json` | Her gün otomatik alınan yedek |

Bir yedeğe dönmek için sunucuyu durdurun, yedek dosyayı `data/koy.json` adıyla kopyalayın ve
sunucuyu başlatın. Panelden **Kaydı indir** ile o anki kaydı da indirebilirsiniz.

## 10. Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| `npm.ps1 cannot be loaded because running scripts is disabled` | `npm` yerine `npm.cmd` yazın ya da Komut İstemi (cmd) kullanın. Kalıcı çözüm: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `bad option: --env-file-if-exists` | Node sürümünüz eski. nodejs.org'dan güncel LTS'i kurun. |
| `EADDRINUSE: address already in use :::3000` | Sunucu zaten açık ya da 3000 portu dolu. Açık pencereyi kapatın veya `.env` içinde `PORT=3001` yapın (adreslerde de 3001 kullanın). |
| Overlay eski görünüyor | `git pull` sonrası sunucuyu yeniden başlatın, tarayıcıda Ctrl+F5 yapın. |
| Overlay'de "bağlantı yok" yazıyor | Sunucu kapalı. `baslat.bat` / `npm.cmd start` ile başlatın. |
| Köy yeni düzende (18×18) görünmüyor | Eski köyler eski ızgarayla kaydedilir. Panelden **Köyü sıfırla**. |
| `[tiktok] "tiktok-live-connector" yüklü değil` | `npm.cmd install` çalıştırın. |
| TikTok'a bağlanmıyor | Canlı yayında olduğunuzdan ve kullanıcı adının `@` olmadan yazıldığından emin olun. Bazı hesaplarda `.env` içine `TIKTOK_SESSION_ID` gerekebilir (bu değer hesabınıza erişim sağlar, kimseyle paylaşmayın). Paketi güncelleyin: `npm.cmd update tiktok-live-connector`. |
| Hediyeler köye işlenmiyor | Seri (combo) hediyeler seri bitince işlenir; birkaç saniye bekleyin. Sunucu penceresinde hata var mı bakın. |
