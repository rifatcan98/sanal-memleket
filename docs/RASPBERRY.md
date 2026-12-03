# Raspberry Pi'de 7/24 sunucu ve kalıcı adres

Bu kılavuz Sanal Memleket sunucusunu evdeki bir Raspberry Pi'de sürekli çalıştırmayı ve
Cloudflare Tunnel ile ona kalıcı bir internet adresi vermeyi anlatır. Örnek adres:
`https://koy.alanadiniz.com/overlay/`. Raspberry Pi 2 Model B ve sonrası için yazıldı.

## Neden?

- **Sabit adres:** LIVE Studio'ya ve telefona bir kez yazılır, bir daha değişmez.
- **Tek köy:** Köy kaydı Pi'de durur. Yayını hangi bilgisayardan yaparsanız yapın aynı köy görünür.
- **Bilgisayar boşta kalır:** Sunucu ve tünel Pi'de çalışır; elektrik gidip gelince kendiliğinden açılır.
  Bilgisayarda yalnızca LIVE Studio (ya da OBS) açık olur.

Köy Pi'de **çizilmez**. Çizimi overlay'i açan cihaz yapar (LIVE Studio, telefon). Pi yalnızca
TikTok'u dinler, köyü kaydeder ve olayları iletir; bu yüzden Pi 2 yeterlidir.

## Bilinmesi gerekenler

| Konu | Açıklama |
| --- | --- |
| Node.js sürümü | Pi 2, 32 bit ARM (ARMv7) işlemcilidir. Node.js 22 bu işlemci için resmi paket verir, **Node.js 24 vermez**. Proje Node 22 ile çalışır. Node 22'nin desteği 2027 baharında biter. |
| Yönetim paneli | Güvenlik için panel yalnızca sunucunun çalıştığı cihazdan açılır. Pi'deki panele bilgisayardan **SSH bağlantısıyla** girilir ([8. adım](#8-yönetim-paneline-bilgisayardan-girme)). İnternete kapalı kalır. |
| SD kart | Köy her değişiklikte dosyaya yazılır. Kaliteli bir kart kullanın ve arada bir yedeği bilgisayara alın ([10. adım](#10-yedek-ve-köy-taşıma)). |
| İnternet | Mümkünse Pi'yi **kabloyla** modeme bağlayın. Pi 2'de dahili Wi-Fi yoktur. |
| Saat dilimi | Gece-gündüz izleyicinin cihazının saatine göredir. Haftalık otomatik kapanış ve günlük yedek ise Pi'nin saatine göre işler. Saat dilimini Türkiye yapın ([3. adım](#3-sistemi-güncelle-ve-saat-dilimini-ayarla)). |

Aşağıdaki komutlar, aksi yazmıyorsa **Pi'de** (SSH ile bağlandığınız terminalde) çalıştırılır.

## 1. SD kartı hazırlama

1. Bilgisayara [Raspberry Pi Imager](https://www.raspberrypi.com/software/)'ı kurun.
2. **Cihaz:** Raspberry Pi 2. **İşletim sistemi:** Raspberry Pi OS (other) → **Raspberry Pi OS Lite (32-bit)**.
3. Ayarları düzenleyin (dişli simgesi ya da "Edit settings"):
   - Ana bilgisayar adı (hostname): `koy`
   - Kullanıcı adı ve parola: istediğiniz bir ad (ör. `pi`) ve güçlü bir parola
   - Yerel ayarlar: saat dilimi `Europe/Istanbul`, klavye `tr`
   - **Hizmetler → SSH'yi etkinleştir** (parola ile)
4. Kartı yazın, Pi'ye takın, ağ kablosunu ve güç kablosunu bağlayın. İlk açılış birkaç dakika sürer.

## 2. Pi'ye bağlanma

Bilgisayarda (Mac: Terminal, Windows: PowerShell):

```bash
ssh pi@koy.local
```

`pi` yerine kendi kullanıcı adınızı yazın. `koy.local` bulunamazsa Pi'nin IP adresini modemin
arayüzünden bulup `ssh pi@192.168.1.50` gibi bağlanın.

## 3. Sistemi güncelle ve saat dilimini ayarla

```bash
sudo apt update && sudo apt full-upgrade -y
```

```bash
sudo apt install -y git curl xz-utils
```

```bash
sudo timedatectl set-timezone Europe/Istanbul
```

## 4. Node.js 22'yi kur

İşlemci türünü kontrol edin. `armv7l` yazmalı:

```bash
uname -m
```

Node.js 22'nin en son ARMv7 paketini indirip kurun:

```bash
NODE_TAR=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/ | grep -oE 'node-v22\.[0-9]+\.[0-9]+-linux-armv7l\.tar\.xz' | head -1) && echo "$NODE_TAR"
```

```bash
curl -fsSLO "https://nodejs.org/dist/latest-v22.x/$NODE_TAR" && sudo tar -xJf "$NODE_TAR" -C /usr/local --strip-components=1 && rm "$NODE_TAR"
```

```bash
node -v
```

`v22.` ile başlayan bir sürüm görmelisiniz.

## 5. Projeyi indir ve ayarla

```bash
cd ~ && git clone https://github.com/rifatcan98/sanal-memleket.git && cd sanal-memleket
```

```bash
npm install --omit=dev --no-audit --no-fund
```

Pi 2'de bu birkaç dakika sürebilir.

```bash
cp .env.example .env && nano .env
```

`TIKTOK_USERNAME=` satırına kullanıcı adınızı `@` olmadan yazın. `HOST=127.0.0.1` ve
`PORT=3000` olduğu gibi kalsın. Kaydetmek için **Ctrl+O**, Enter, çıkmak için **Ctrl+X**.

Elle bir deneme yapın:

```bash
npm start
```

`[sunucu] Overlay: http://127.0.0.1:3000/overlay/` satırını gördükten sonra **Ctrl+C** ile durdurun.

## 6. Sunucuyu servis yap

Sunucunun Pi açılınca kendiliğinden başlaması ve çökerse yeniden açılması için servis olarak kurun.
Komut, servis dosyasındaki kullanıcı adını, klasörü ve Node yolunu otomatik doldurur:

```bash
sed -e "s#__KULLANICI__#$USER#g" -e "s#__KLASOR__#$PWD#g" -e "s#__NODE__#$(command -v node)#g" deploy/sanal-memleket.service | sudo tee /etc/systemd/system/sanal-memleket.service > /dev/null
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now sanal-memleket
```

Durumu ve günlüğü görmek için:

```bash
systemctl status sanal-memleket
```

```bash
journalctl -u sanal-memleket -f
```

Günlükte `[sunucu] Overlay:` satırı görünmelidir. TikTok kullanıcı adı yazılıysa yayında değilken
`Bağlanılamadı (… şu an canlı mı?)` görmek normaldir. Günlükten **Ctrl+C** ile çıkın; servis çalışmaya devam eder.

## 7. Kalıcı tünel

Alan adınız Cloudflare'de olmalıdır. Aşağıda `koy.alanadiniz.com` yerine kullanmak istediğiniz
adresi yazın.

**cloudflared'ı kurun:**

```bash
curl -fsSLO https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-armhf.deb && sudo dpkg -i cloudflared-linux-armhf.deb && rm cloudflared-linux-armhf.deb
```

```bash
cloudflared --version
```

**Cloudflare hesabına bağlayın:**

```bash
cloudflared tunnel login
```

Terminal bir adres yazar. O adresi **bilgisayarınızın tarayıcısında** açın, Cloudflare'e girip alan
adınızı seçin. Terminalde "You have successfully logged in" görünce devam edin.

**Tüneli oluşturun ve adrese bağlayın:**

```bash
cloudflared tunnel create sanal-memleket
```

Çıktıdaki tünel kimliğini (`6ff42ae2-…` gibi uzun bir kimlik) not edin.

```bash
cloudflared tunnel route dns sanal-memleket koy.alanadiniz.com
```

**Ayar dosyasını yerleştirin.** `TUNEL_ID` satırına not ettiğiniz kimliği, `ADRES` satırına
adresinizi yazarak çalıştırın:

```bash
TUNEL_ID=6ff42ae2-765d-4adf-8112-31c55c1551ef
```

```bash
ADRES=koy.alanadiniz.com
```

```bash
sudo mkdir -p /etc/cloudflared && sudo cp ~/.cloudflared/$TUNEL_ID.json /etc/cloudflared/ && sed -e "s#TUNEL-KIMLIGI#$TUNEL_ID#g" -e "s#koy.alanadiniz.com#$ADRES#g" deploy/cloudflared-config.example.yml | sudo tee /etc/cloudflared/config.yml > /dev/null
```

**Tüneli servis yapın:**

```bash
sed -e "s#__CLOUDFLARED__#$(command -v cloudflared)#g" deploy/cloudflared-koy.service | sudo tee /etc/systemd/system/cloudflared-koy.service > /dev/null
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now cloudflared-koy
```

```bash
journalctl -u cloudflared-koy -f
```

`Registered tunnel connection` satırlarını görünce tünel hazırdır. Bilgisayarda ya da telefonda açın:

```
https://koy.alanadiniz.com/overlay/
```

`https://koy.alanadiniz.com/admin/` ise **403** vermelidir. Bu doğru davranış: panel internete kapalıdır.

> Komut satırı yerine Cloudflare'in web panelini de kullanabilirsiniz: **Zero Trust → Networks →
> Tunnels → Create a tunnel**. Panelin verdiği `sudo cloudflared service install <token>` komutunu
> Pi'de çalıştırın. **Public hostname** olarak `koy.alanadiniz.com` → `http://127.0.0.1:3000` girin.
> Bu yolda 7. adımdaki ayar dosyası ve `cloudflared-koy` servisi gerekmez. Panelin menü adları
> zamanla değişebilir.

## 8. Yönetim paneline bilgisayardan girme

Panel yalnızca Pi'nin kendisinden açılır. Bilgisayardan girmek için SSH ile güvenli bir bağlantı
kurulur. Bilgisayarda (Mac: Terminal, Windows: PowerShell):

```bash
ssh -N -L 3000:127.0.0.1:3000 pi@koy.local
```

Parolayı girdikten sonra pencere boş bekler; bu normaldir. Bu pencere **açıkken** bilgisayarın
tarayıcısında açın:

```
http://127.0.0.1:3000/admin/
```

Panel Pi'deki köyü yönetir. Ücretsiz ev, görünüm, senaryolar ve kartpostal gibi bütün özellikler
çalışır. Pencereyi kapatınca bağlantı kesilir; Pi'deki sunucu çalışmaya devam eder.

> Bilgisayarınızda aynı anda kendi sunucunuz da çalışıyorsa (`npm start`) 3000 portu doludur.
> Ya onu kapatın ya da `ssh -N -L 3001:127.0.0.1:3000 pi@koy.local` yazıp paneli
> `http://127.0.0.1:3001/admin/` adresinden açın.

## 9. LIVE Studio ve telefon

- **LIVE Studio → Kaynak ekle → Bağlantı:** `https://koy.alanadiniz.com/overlay/`
  (Özel çözünürlük 1080×1920, Her zaman aktif tut ve Sesi aç açık).
- **Telefonda deneme:** Aynı adresi tarayıcıda açın. Kapalı alanları görmek için sonuna `?guides=1` ekleyin.

Adres artık değişmez; bilgisayarda `cloudflared` çalıştırmaya gerek kalmaz.

## 10. Yedek ve köy taşıma

**Var olan köyü Pi'ye taşıma** (ör. Windows'taki köy):

1. Pi'de sunucuyu durdurun: `sudo systemctl stop sanal-memleket`
2. Bilgisayarda, proje klasöründe:
   ```bash
   scp data/koy.json pi@koy.local:~/sanal-memleket/data/koy.json
   ```
3. Pi'de başlatın: `sudo systemctl start sanal-memleket`

**Pi'deki köyün yedeğini bilgisayara alma:** Paneldeki **Kaydı indir** düğmesi ya da bilgisayarda:

```bash
scp pi@koy.local:~/sanal-memleket/data/koy.json koy-yedek.json
```

Pi her gün `data/yedekler/` klasörüne kendisi de bir yedek alır. Kartpostal ve timelapse
kareleri Pi'de `data/kartpostallar/` klasöründe birikir:

```bash
scp -r pi@koy.local:~/sanal-memleket/data/kartpostallar .
```

## 11. Güncelleme

Pi'de, proje klasöründe:

```bash
cd ~/sanal-memleket && ./deploy/guncelle.sh
```

Betik kodu indirir, paketleri kurar ve sunucuyu yeniden başlatır. Köy kaydedilip kaldığı yerden
devam eder. Ardından LIVE Studio'da kaynağın önbelleğini yenileyin.

## 12. Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| `ssh: Could not resolve hostname koy.local` | Pi'nin IP adresini modemden bulun ve `ssh pi@192.168.x.x` kullanın. |
| `node -v` sürüm yerine hata veriyor | `uname -m` çıktısı `armv7l` değilse (ör. `aarch64`, 64 bit sistem) 4. adımdaki `armv7l` yerine `arm64` yazın. |
| `systemctl status sanal-memleket` → `failed` | `journalctl -u sanal-memleket -n 50` ile hatayı okuyun. Çoğu zaman `.env` hatası (`PORT` satırı) ya da eksik `npm install`. |
| Tünel adresi 502 / "Bad gateway" | Sunucu çalışmıyor: `sudo systemctl restart sanal-memleket`. |
| Tünel adresi hiç açılmıyor | `journalctl -u cloudflared-koy -n 50`. `config.yml`'deki kimlik ve dosya yolu `cloudflared tunnel list` çıktısıyla aynı olmalı. |
| Panelde "TikTok: Yeniden bağlanıyor…" | Yayında değilseniz normaldir. Yayındaysanız Pi'nin internetini ve `.env`'deki kullanıcı adını kontrol edin. |
| Pi yavaş, panel geç açılıyor | Pi 2 için normal olabilir; overlay ve yayın etkilenmez. Masaüstü sürümü değil **Lite** sürüm kurulu olmalı. |
| Saat ya da haftalık kapanış yanlış | `timedatectl` ile saat dilimini kontrol edin (`Europe/Istanbul`). |
