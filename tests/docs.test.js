'use strict';

/*
 * Belge tutarlılık testleri: kod değişip belge eski kalmasın.
 *
 * Belgelerde adı geçen fonksiyon, uç, olay ve adres parametreleri kodda gerçekten var mı;
 * koddaki her uç, olay, adres parametresi ve test dosyası belgede yazıyor mu; sürüm numarası
 * package.json, package-lock.json, CHANGELOG.md ve docs/BAGLAM.md'de aynı mı? Bu test kırılırsa kodu değil
 * ilgili belgeyi güncelleyin (ya da belgedeki eski adı düzeltin).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { BUILDING_INFO } = require('../src/village');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const listJs = (dir) =>
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? listJs(path.join(dir, d.name)) : /\.(js|mjs|html|json)$/.test(d.name) ? [path.join(dir, d.name)] : []);

const MIMARI = read('docs/MIMARI.md');
const OVERLAY = read('overlay/app.js');
const SERVER = read('src/server.js');
const SOURCE = ['src', 'overlay', 'admin', 'config', 'tests', 'scripts'].flatMap(listJs).map(read).join('\n');

/** Belgenin bir `## ` / `### ` başlığı altındaki metni. */
function section(doc, heading) {
  const start = doc.indexOf(heading);
  assert.ok(start >= 0, `"${heading}" başlığı bulunamadı`);
  const rest = doc.slice(start + heading.length);
  const next = rest.search(/\n#{2,3} /);
  return next < 0 ? rest : rest.slice(0, next);
}

test('sürüm package.json, package-lock.json, CHANGELOG.md en üstü ve docs/BAGLAM.md\'de aynı', () => {
  const pkg = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, pkg.version, 'package-lock.json "version" eski: npm install çalıştırın ya da elle düzeltin');
  assert.equal(lock.packages[''].version, pkg.version, 'package-lock.json packages[""].version eski');
  const top = read('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m);
  assert.ok(top, "CHANGELOG.md'de sürüm başlığı yok");
  assert.equal(top[1], pkg.version, "CHANGELOG.md'nin en üstündeki sürüm package.json ile aynı olmalı");
  const baglam = read('docs/BAGLAM.md').match(/\*\*Güncel sürüm:\*\* (\d+\.\d+\.\d+)/);
  assert.ok(baglam, 'docs/BAGLAM.md\'de "**Güncel sürüm:**" satırı yok');
  assert.equal(baglam[1], pkg.version, 'docs/BAGLAM.md → "Güncel durum" bölümünü bu sürüme göre güncelleyin');
});

test('sürüm numaraları kurala göre artıyor (PATCH / MINOR / MAJOR, atlama yok)', () => {
  // Kural (CONTRIBUTING.md → Sürüm ve belgeler): her sürüm bir öncekinden tam bir adım ileride.
  //   PATCH 1.2.3 → 1.2.4 · MINOR 1.2.3 → 1.3.0 · MAJOR 1.2.3 → 2.0.0
  const versions = [...read('CHANGELOG.md').matchAll(/^## (\d+)\.(\d+)\.(\d+)\b/gm)]
    .map((m) => m.slice(1, 4).map(Number))
    .reverse(); // en eskiden en yeniye
  assert.ok(versions.length > 1);
  for (let i = 1; i < versions.length; i++) {
    const [a, b, c] = versions[i - 1];
    const next = versions[i].join('.');
    const allowed = [`${a}.${b}.${c + 1}`, `${a}.${b + 1}.0`, `${a + 1}.0.0`];
    assert.ok(
      allowed.includes(next),
      `CHANGELOG.md: ${a}.${b}.${c} → ${next} geçersiz. Olabilecekler: ${allowed[0]} (PATCH), ` +
        `${allowed[1]} (MINOR), ${allowed[2]} (MAJOR)`,
    );
  }
});

test("sunucudaki her uç docs/MIMARI.md'de yazıyor", () => {
  const routes = [...new Set(SERVER.match(/'(?:GET|POST) \/[^']+'/g).map((r) => r.slice(1, -1)))];
  assert.ok(routes.length > 10);
  const missing = routes.filter((r) => !MIMARI.includes(`\`${r}`));
  assert.deepEqual(missing, [], "docs/MIMARI.md → API tablosuna ekleyin");
});

test("sunucunun ürettiği her olay docs/MIMARI.md olay tablosunda yazıyor", () => {
  const types = new Set([...SOURCE.matchAll(/\btype: '([a-z_]+)'/g)].map((m) => m[1]));
  for (const k of Object.keys(BUILDING_INFO)) types.delete(k); // bina türleri olay değildir
  const src = ['src/village.js', 'src/game.js', 'src/server.js'].map(read).join('\n');
  const emitted = [...types].filter((t) => src.includes(`type: '${t}'`));
  const table = section(MIMARI, '## Olaylar');
  const missing = emitted.filter((t) => !table.includes(`\`${t}\``));
  assert.deepEqual(missing, [], 'docs/MIMARI.md → Olaylar tablosuna ekleyin');
});

test('overlay adres parametreleri belgede ve app.js başındaki açıklamada yazıyor', () => {
  const keys = [...new Set([...OVERLAY.matchAll(/params\.get\('([a-z]+)'\)/g)].map((m) => m[1]))];
  assert.ok(keys.length >= 5);
  const header = OVERLAY.slice(0, OVERLAY.indexOf('*/'));
  const docParams = section(MIMARI, '### Adres parametreleri');
  assert.deepEqual(keys.filter((k) => !docParams.includes(`?${k}=`)), [], 'docs/MIMARI.md → Adres parametreleri');
  assert.deepEqual(keys.filter((k) => !header.includes(`?${k}=`)), [], 'overlay/app.js başındaki açıklama');
});

test("her test dosyası docs/MIMARI.md test tablosunda yazıyor", () => {
  const files = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => /\.(test\.js|mjs)$/.test(f));
  const table = section(MIMARI, '## Testler');
  assert.deepEqual(files.filter((f) => !table.includes(`tests/${f}`)), [], 'docs/MIMARI.md → Testler tablosuna ekleyin');
});

test('belgelerde adı geçen kod tanımlayıcıları kodda var (silinen ya da adı değişen kalmadı)', () => {
  // Kod adı gibi görünen (camelCase, alt çizgili ya da BÜYÜK_HARF) `…` içindeki sözcükler.
  const looksLikeCode = (w) => /[a-z][A-Z]|_|^[A-Z][A-Z0-9_]+$/.test(w);
  const ALLOW = new Set(['drawX', 'TIKTOK_SESSION_ID', 'TIKTOK_USERNAME', 'DATA_FILE', 'LICENSE']);
  const missing = [];
  for (const doc of ['docs/MIMARI.md', 'docs/BAGLAM.md', 'AGENTS.md', 'CONTRIBUTING.md', 'README.md']) {
    for (const [, w] of read(doc).matchAll(/`([A-Za-z_][A-Za-z0-9_]{2,})(?:\(\))?`/g)) {
      if (looksLikeCode(w) && !ALLOW.has(w) && !SOURCE.includes(w)) missing.push(`${doc}: ${w}`);
    }
  }
  assert.deepEqual([...new Set(missing)], [], 'Belgedeki adı güncelleyin ya da kaldırın');
});
