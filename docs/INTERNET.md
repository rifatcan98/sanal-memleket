# Overlay'i internete açma (Cloudflare Tunnel)

TikTok LIVE Studio'nun **Bağlantı** kaynağı `http://127.0.0.1:3000` gibi yerel adresleri kabul
etmeyebilir. Bu durumda oyunu kendi bilgisayarınızda çalıştırmaya devam edip Cloudflare
Tunnel ile ona `https://koy.alanadiniz.com` gibi bir internet adresi verebilirsiniz.

- Oyun yine **sizin bilgisayarınızda** çalışır. Tünel yalnızca bir kapı açar.
- Cloudflare Pages (ücretsiz sabit hosting) bu oyunu çalıştıramaz. Sunucu sürekli çalışmalı,
  TikTok'u dinlemeli ve köyü kaydetmelidir. Tunnel ücretsizdir ve bunun için doğru araçtır.
- **İnternetten yalnızca overlay görünür.** Tünelden gelen istekler yönetim paneline
  (`/admin/`) ve API'ye ulaşamaz (403). Panel yalnızca bu bilgisayardan,
  `http://127.0.0.1:3000/admin/` adresinden açılır. Böylece adresi bulan biri sahte hediye
  gönderemez ya da köyü sıfırlayamaz.
- Sunucu kapalıyken internet adresi hata verir (502). Önce `npm start`, sonra tünel.

> **iPad / tablet için kısa yol:** `baslat.bat` → **1** tüneli kendisi açar, adresi sunucu
> penceresine yazar ve yönetim panelinde karekodunu gösterir (Mac'te `baslat.command` → **1**; elle: `TUNNEL=1 npm start`).
> Aşağıdaki komutlara gerek kalmaz; yalnızca cloudflared kurulu olmalı (`baslat.bat` / `baslat.command` kurmayı önerir).
> Ayrıntı: [KURULUM.md → iPad'den yayın](KURULUM.md#ipadden-ya-da-telefondan-ekran-paylaşımıyla-yayın).

## 1. cloudflared'ı kurun

**macOS** ([Homebrew](https://brew.sh) ile):

```bash
brew install cloudflared
```

**Windows** (Komut İstemi):

```bat
winget install --id Cloudflare.cloudflared
```

Kurulumdan sonra terminali kapatıp yeniden açın.

## 2. Hızlı deneme (alan adı gerekmez)

Sunucu çalışırken ikinci bir terminal penceresinde şunu çalıştırın:

```bash
cloudflared tunnel --url http://127.0.0.1:3000
```

Birkaç saniye sonra şuna benzer bir adres yazar:

```
https://rastgele-kelimeler.trycloudflare.com
```

Overlay adresi bunun sonuna `/overlay/` eklenmiş halidir. Önce tarayıcıda açıp köyü görün,
sonra LIVE Studio'ya yapıştırın:

```
https://rastgele-kelimeler.trycloudflare.com/overlay/
```

Bu adres her çalıştırmada değişir. Kalıcı adres için 3. adıma geçin.

## 3. Kendi alan adınızla kalıcı adres

Alan adınız Cloudflare'de olmalıdır. `koy.alanadiniz.com` yerine istediğiniz alt alan adını yazın.

```bash
cloudflared tunnel login
```

Tarayıcı açılır; Cloudflare'e girip alan adınızı seçin.

```bash
cloudflared tunnel create sanal-memleket
```

```bash
cloudflared tunnel route dns sanal-memleket koy.alanadiniz.com
```

Bu üç komut bir kez çalıştırılır. Her yayında, sunucu çalışırken tüneli şöyle açın:

```bash
cloudflared tunnel run --url http://127.0.0.1:3000 sanal-memleket
```

LIVE Studio'ya yazılacak adres:

```
https://koy.alanadiniz.com/overlay/
```

`.env` içinde `PORT` değerini değiştirdiyseniz komutlardaki `3000` yerine onu yazın.

## 4. TikTok LIVE Studio

1. **Kaynak ekle → Bağlantı**: adres `https://…/overlay/`.
2. **Özel çözünürlük** açık, **1080 × 1920**.
3. **Her zaman aktif tut** açık (köy yayın dışında da çalışmaya devam eder).
4. Sesin yayına gitmesi için **Sesi aç** açık kalsın.

Kamera köyün arkasında görünsün isterseniz adresin sonuna `?bg=transparent` ekleyin.

## Sık sorulanlar

**Oyun Mac'te, yayın Windows'ta olabilir mi?** Evet. Sunucu ve tünel Mac'te çalışırken
Windows'taki LIVE Studio internet adresini kullanabilir. Yönetim paneli ise yalnızca Mac'te açılır.

**Adres neden 403 veriyor?** `/admin/` ya da `/api/…` açmaya çalışıyorsunuz. Bunlar internetten
kapalıdır. Overlay için adresin `/overlay/` ile bittiğinden emin olun.

**502 ya da "Bad gateway"?** Sunucu çalışmıyor ya da port farklı. `npm start` penceresine bakın.
