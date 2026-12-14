'use strict';

/*
 * baslat.bat denetimi. CI Linux'ta çalıştığı için dosya gerçekten çalıştırılmaz; Windows komut
 * isteminin (cmd) sık yapılan hatalarına karşı metin olarak denetlenir:
 * eksik etiket, blok içinde kaçırılmamış parantez, Türkçe karakter, satır sonları ve
 * güncellemenin dosyanın kendisini değiştirdiğinde bozulmaması.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAW = fs.readFileSync(path.join(__dirname, '..', 'baslat.bat'), 'utf8');
const LINES = RAW.replace(/\r\n/g, '\n').split('\n');
const code = (l) => l.trim();
const isComment = (l) => /^(rem\b|::)/i.test(code(l));

test('baslat.bat CRLF satır sonlu ve yalnızca ASCII (cmd Türkçe harfleri bozabilir)', () => {
  assert.ok(!/[^\r]\n/.test(RAW), 'baslat.bat Windows satır sonu (CRLF) kullanmalı (.gitattributes)');
  const bad = LINES.map((l, i) => [i + 1, l]).filter(([, l]) => /[^\x00-\x7F]/.test(l));
  assert.deepEqual(bad, [], 'Türkçe harf yerine ASCII yazın (ş→s, ı→i, ğ→g, ü→u, ö→o, ç→c)');
});

test('baslat.bat: her goto / call :etiket karşılığı olan bir etikete gider', () => {
  const labels = new Set(LINES.filter((l) => /^:[a-z_]+\s*$/i.test(code(l))).map((l) => code(l).slice(1).toLowerCase()));
  const targets = [];
  for (const l of LINES) {
    if (isComment(l)) continue;
    for (const m of l.matchAll(/\b(?:goto\s+|call\s+:)([a-z_]+)/gi)) targets.push(m[1].toLowerCase());
  }
  assert.ok(targets.length > 10);
  assert.deepEqual(targets.filter((t) => t !== 'eof' && !labels.has(t)), []);
});

test('baslat.bat: parantezli blok içindeki echo satırlarında parantez ve yönlendirme yok', () => {
  // Blok içindeki echo'da ")" bloğu erkenden kapatır; her yerde ">", "<", "|", "&" komut sayılır.
  let depth = 0;
  const bad = [];
  LINES.forEach((l, i) => {
    const c = code(l);
    if (isComment(l)) return;
    if (/^echo\b/i.test(c)) {
      const text = c.replace(/^echo\.?/i, '');
      if (/[<>|&]/.test(text)) bad.push(`${i + 1}: ${c}`);
      if (depth > 0 && /[()]/.test(text)) bad.push(`${i + 1}: ${c}`);
      return;
    }
    const noQuotes = c.replace(/"[^"]*"/g, '""');
    if (/^\)/.test(noQuotes)) depth--;
    if (/\($/.test(noQuotes)) depth++;
  });
  assert.equal(depth, 0, 'açılan ve kapanan bloklar eşit değil');
  assert.deepEqual(bad, []);
});

test('baslat.bat: menü seçim yapılmazsa köyü kendiliğinden başlatır', () => {
  assert.match(RAW, /choice \/c 123456 \/n \/t 15 \/d 1 /);
  assert.match(RAW, /if errorlevel 6 exit \/b 0/);
});

test('baslat.bat: TikTok kullanıcı adı boşsa sorulur, menüden değiştirilebilir', () => {
  assert.match(RAW, /if not defined TT_AD node scripts\\tiktok-hesap\.js --bossa/);
  assert.match(RAW, /^\s*node scripts\\tiktok-hesap\.js\r?$/m);
  assert.match(RAW, /TIKTOK_USERNAME/);
});

test('baslat.bat: varsayılan başlatma iPad / tablet tüneliyle, cloudflared yoksa kurmayı önerir', () => {
  assert.match(RAW, /if not defined TUNNEL set "TUNNEL=1"/);
  assert.match(RAW, /set "TUNNEL=0"/);
  assert.match(RAW, /if "%TUNNEL%"=="1" call :cloudflared_hazirla/);
  // Sormadan kurmaz.
  const ask = RAW.indexOf('Simdi kurulsun mu');
  const install = RAW.indexOf('winget install --id Cloudflare.cloudflared');
  assert.ok(ask > 0 && install > ask);
});

test('baslat.bat: güncelleme geçici kopyadan yapılır, yeni dosya aynı satırda başlatılır', () => {
  // git pull baslat.bat'ı değiştirirse cmd eski dosyanın kaldığı yerden okumaya devam eder ve
  // bozuk komutlar çalışır. Güncelleme %TEMP% kopyasından yapılır; dönüşte yeni baslat.bat
  // aynı satırda (önceden okunmuş) çağrılır.
  const line = LINES.find((l) => /__guncelle/.test(l) && /^call\b/i.test(code(l)));
  assert.ok(line, 'güncelleme çağrısı bulunamadı');
  assert.match(line, /^call "%TEMP%\\sanal-memleket-guncelle\.bat" __guncelle %MOD% "%CD%" & "%~f0" basla$/);
  assert.match(RAW, /copy \/y "%~f0" "%TEMP%\\sanal-memleket-guncelle\.bat"/);
  // Geçici kopya proje klasörüne geçmeden önce güncelleme bölümüne atlamalı.
  const jump = LINES.findIndex((l) => /goto guncelle_calis/.test(l));
  const cd = LINES.findIndex((l) => /cd \/d "%~dp0"/.test(l));
  assert.ok(jump >= 0 && jump < cd);
});

test('baslat.bat: güncelleme yerel değişiklikleri sormadan silmez', () => {
  assert.match(RAW, /git pull --ff-only/);
  assert.ok(!/git reset --hard|git clean|git checkout -- \.(\s|$)/.test(RAW), 'yıkıcı git komutu kullanmayın');
  assert.match(RAW, /git stash push/);
  assert.match(RAW, /call npm\.cmd update/);
});

test('baslat.bat: ZIP ile indirilmiş klasör Git olmadan ZIP indirerek güncellenir', () => {
  // .git yoksa git pull denenmez; scripts/zip-guncelle.js çalışır, sonra paketler kurulur.
  const zipJump = LINES.findIndex((l) => /if not exist \.git goto zip_guncelle/.test(l));
  const gitCheck = LINES.findIndex((l) => /where git/.test(l) && !isComment(l));
  assert.ok(zipJump >= 0 && zipJump < gitCheck, '.git denetimi git aramasından önce olmalı');
  const start = LINES.findIndex((l) => code(l) === ':zip_guncelle');
  const block = LINES.slice(start, start + 12).map(code);
  assert.ok(block.includes('node scripts\\zip-guncelle.js'));
  assert.ok(block.includes('call :paketler'));
});

test('baslat.bat: "köy açık mı" denetimi cevabın gerçekten köy verisi olduğuna bakar', () => {
  const line = LINES.find((l) => l.includes('/api/state'));
  assert.ok(line.includes('statusCode===200') && line.includes('s.grid') && line.includes('buildings'));
});

test('baslat.bat: .env\'deki tek tırnaklar da temizlenir', () => {
  assert.ok(RAW.includes('set "TT_AD=%TT_AD:\'=%"'));
  assert.ok(RAW.includes('set "PANEL_PORT=%PANEL_PORT:\'=%"'));
});
