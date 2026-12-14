'use strict';

/*
 * baslat.command (macOS başlatıcı) denetimi. CI Linux'ta çalışır: dosya metin olarak denetlenir,
 * bash sözdizimi (bash -n) denenir ve menü geçici bir klasörde sahte npm / open komutlarıyla
 * gerçekten çalıştırılır. macOS'taki bash 3.2 olduğu için bash 4 özellikleri yasaktır.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const FILE = path.join(ROOT, 'baslat.command');
const RAW = fs.readFileSync(FILE, 'utf8');
const hasBash = spawnSync('bash', ['--version']).status === 0;
const KOD = RAW.split('\n').filter((l) => !l.trim().startsWith('#')).join('\n'); // yorumsuz

test('baslat.command LF satır sonlu, #!/bin/bash ile başlar ve yalnızca ASCII', () => {
  assert.ok(!RAW.includes('\r'), 'baslat.command Unix satır sonu (LF) kullanmalı (.gitattributes)');
  assert.ok(RAW.startsWith('#!/bin/bash\n'));
  const bad = RAW.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /[^\x00-\x7F]/.test(l));
  assert.deepEqual(bad, [], 'Terminal kodlaması ne olursa olsun okunsun diye ASCII yazın');
});

test('baslat.command git\'te çalıştırılabilir (çift tıklama için 755)', (t) => {
  let mode;
  try {
    mode = execFileSync('git', ['ls-files', '-s', 'baslat.command'], { cwd: ROOT, encoding: 'utf8' }).slice(0, 6);
  } catch {
    return t.skip('git yok');
  }
  if (!mode) return t.skip('dosya henüz git\'e eklenmemiş');
  assert.equal(mode, '100755', 'git update-index --chmod=+x baslat.command');
});

test('baslat.command: bash 3.2 ile uyumlu, sözdizimi doğru', (t) => {
  for (const [re, ad] of [[/\$\{[a-z_]+(,,|\^\^)/i, '${x,,}'], [/declare -A/, 'declare -A'], [/\bmapfile\b|\breadarray\b/, 'mapfile'], [/&>>/, '&>>'], [/\|&/, '|&']]) {
    assert.ok(!re.test(KOD), `bash 4 özelliği: ${ad}`);
  }
  if (!hasBash) return t.skip('bash yok');
  const r = spawnSync('bash', ['-n', FILE], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('baslat.command: kendini değiştiren güncellemeye karşı tüm kod tek fonksiyonda, son satır çıkar', () => {
  const lines = RAW.trimEnd().split('\n');
  assert.equal(lines.at(-1), 'ana "$@"; exit');
  assert.match(RAW, /exec \/bin\/bash "\$BETIK" basla/);
  // Fonksiyonların dışında komut yok (yorum ve boş satır hariç).
  let depth = 0;
  const outside = [];
  for (const l of lines.slice(0, -1)) {
    if (/^[a-z_]+\(\) \{$/.test(l)) depth++;
    else if (l === '}') depth--;
    else if (depth === 0 && l.trim() && !l.startsWith('#')) outside.push(l);
  }
  assert.deepEqual(outside, []);
});

test('baslat.command: baslat.bat\'taki menünün aynısı (15 sn sonra tünelle başlar) ve uygulama simgesi', () => {
  assert.match(RAW, /read -r -n 1 -t 15 SECIM/);
  assert.match(RAW, /\[ -n "\$SECIM" \] \|\| SECIM=1/);
  assert.match(RAW, /1\) TUNNEL=1; basla; exit ;;/);
  assert.match(RAW, /2\) TUNNEL=0; basla; exit ;;/);
  assert.match(RAW, /node scripts\/tiktok-hesap\.js --bossa/);
  assert.match(RAW, /guncelle oyun/);
  assert.match(RAW, /guncelle tum/);
  assert.match(RAW, /osacompile -o "\$HEDEF"/);
  // Güncelleme: yerel değişikliği sormadan silmez, ZIP klasörü Git'siz güncellenir.
  assert.match(RAW, /git pull --ff-only/);
  assert.match(RAW, /git stash push/);
  assert.ok(!/git reset --hard|git clean|git checkout -- \.(\s|$)/.test(RAW), 'yıkıcı git komutu kullanmayın');
  assert.match(RAW, /if \[ ! -d \.git \]; then\n\s*zip_guncelle/);
  assert.match(RAW, /node scripts\/zip-guncelle\.js/);
  // cloudflared'ı sormadan kurmaz.
  const ask = RAW.indexOf('Simdi kurulsun mu');
  assert.ok(ask > 0 && RAW.indexOf('brew install cloudflared') > ask);
});

/** Proje dosyalarının bir kopyasında betiği sahte npm / open ile çalıştırır. */
function calistir(girdi, env = '') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'baslat-command-'));
  const bin = path.join(dir, '_bin');
  const log = path.join(dir, '_log');
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(dir, 'scripts'));
  for (const f of ['baslat.command', 'package.json', 'scripts/tiktok-hesap.js']) {
    fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  }
  // Bu makinede 3000'de başka bir sunucu olsa bile "köy zaten açık" sanılmasın.
  fs.writeFileSync(path.join(dir, '.env.example'), fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8').replace(/^PORT=.*$/m, 'PORT=1'));
  if (env !== null) fs.writeFileSync(path.join(dir, '.env'), env);
  const stub = (name, body) => fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  stub('npm', `echo "npm $* TUNNEL=$TUNNEL" >> "${log}"`);
  stub('open', `echo "open $*" >> "${log}"`);
  stub('cloudflared', 'exit 0');
  const r = spawnSync('bash', [path.join(dir, 'baslat.command')], {
    input: girdi,
    encoding: 'utf8',
    timeout: 20000,
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TUNNEL: '', CLOUDFLARED_PATH: '' },
  });
  const sonuc = { ...r, log: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '', dir };
  sonuc.envText = fs.existsSync(path.join(dir, '.env')) ? fs.readFileSync(path.join(dir, '.env'), 'utf8') : '';
  fs.rmSync(dir, { recursive: true, force: true });
  return sonuc;
}

test('baslat.command çalışır: menüde TikTok adı ve sürüm, 7 çıkar', { skip: !hasBash || process.platform === 'win32' }, () => {
  const r = calistir('7', 'TIKTOK_USERNAME="@koyum_tv"\r\nPORT=1\r\n');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /TikTok hesabi: @koyum_tv/);
  assert.match(r.stdout, new RegExp(`surum ${require('../package.json').version.replace(/\./g, '\\.')}`));
  assert.equal(r.log, '');
});

test('baslat.command: .env yoksa oluşturur, boş kullanıcı adını sorar; seçim gelmezse tünelle başlar', { skip: !hasBash || process.platform === 'win32' }, () => {
  // Kullanıcı adı yazıldıktan sonra girdi biter: menü beklemeden 1'i (tünel) seçmiş sayılır.
  const r = calistir('koyum_tv\n', null);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\.env dosyasi olusturuldu/);
  assert.match(r.envText, /^TIKTOK_USERNAME=koyum_tv$/m);
  assert.match(r.stdout, /TikTok hesabi: @koyum_tv/);
  assert.match(r.log, /^npm start TUNNEL=1$/m);
});

test('baslat.command: 2 tünelsiz başlatır, ilk seferde paketleri kurar ve paneli açar', { skip: !hasBash || process.platform === 'win32' }, () => {
  const r = calistir('2x', 'TIKTOK_USERNAME=koyum_tv\nPORT=1\n');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.log, /^npm install TUNNEL=0$/m);
  assert.match(r.log, /^npm start TUNNEL=0$/m);
  assert.ok(r.log.indexOf('npm install') < r.log.indexOf('npm start'));
});

test('baslat.command: menüde seçimden sonra bekleyen Enter temizlenir; köy denetimi köy verisine bakar', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'baslat.command'), 'utf8');
  const menu = src.indexOf('read -r -n 1 -t 15 SECIM');
  assert.ok(menu > 0 && src.indexOf('klavyeyi_bosalt', menu) > menu);
  assert.ok(/read -r -s -n 1 -t 1 _/.test(src), 'bash 3.2 tam sayı süre');
  const line = src.split('\n').find((l) => l.includes('/api/state'));
  assert.ok(line.includes('statusCode===200') && line.includes('s.grid'));
});
