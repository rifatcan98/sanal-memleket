'use strict';

/*
 * Git olmadan güncelleme: projenin ZIP'ini GitHub'dan indirir ve dosyaları bu klasöre yazar.
 * Proje ZIP ile indirildiyse (klasörde .git yoksa) baslat.bat ve baslat.command bunu çağırır; elle de çalışır:
 *
 *   node scripts/zip-guncelle.js
 *
 * Köy kaydına ve kişisel ayarlara dokunulmaz: data/, .env, config/local.json, node_modules/ ve
 * .git/ hiç yazılmaz. Yeni sürüm eskisinden küçükse (geliştirici kopyası) hiçbir şey yazılmaz.
 * ZIP önce tamamen indirilip denetlenir (CRC), sonra yazılır; yarım indirme dosyaları bozmaz.
 * Bağımlılık yok: ZIP, Node'un zlib modülüyle açılır.
 */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const ROOT = path.resolve(__dirname, '..');
const ZIP_URL = 'https://codeload.github.com/rifatcan98/sanal-memleket/zip/refs/heads/main';

/** Güncellemenin asla yazmadığı yerler (köy kaydı, gizli ayarlar, paketler). */
const KORUNAN_KLASOR = ['data/', 'node_modules/', '.git/'];
const KORUNAN_DOSYA = ['.env', 'config/local.json'];

/**
 * ZIP arabelleğini açar: [{ name, data, executable }] (klasör girdileri hariç). executable: ZIP'te
 * Unix "çalıştırılabilir" izni var (GitHub ZIP'inde baslat.command); Mac'te çift tıklamak için gerekir.
 */
function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('İndirilen dosya bir ZIP değil.');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP bozuk (içindekiler listesi).');
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const external = buf.readUInt32LE(p + 38);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`ZIP bozuk: ${name}`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + compSize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = zlib.inflateRawSync(raw);
    else throw new Error(`ZIP'te desteklenmeyen sıkıştırma (${method}): ${name}`);
    if (zlib.crc32(data) !== crc) throw new Error(`ZIP bozuk (CRC): ${name}`);
    files.push({ name, data, executable: ((external >>> 16) & 0o111) !== 0 });
  }
  return files;
}

/**
 * GitHub ZIP'indeki üst klasörü ("sanal-memleket-main/") atar, korunan ve güvensiz yolları
 * eler: [{ rel, data, executable }]. package.json ve baslat.bat yoksa bu proje değildir, hata verir.
 */
function planFiles(files) {
  const plan = [];
  for (const { name, data, executable } of files) {
    const slash = name.indexOf('/');
    if (slash < 0) continue;
    const rel = name.slice(slash + 1).replace(/\\/g, '/');
    if (!rel) continue;
    if (rel.startsWith('/') || /^[a-z]:/i.test(rel) || rel.split('/').includes('..')) {
      throw new Error(`ZIP'te güvensiz dosya yolu: ${name}`);
    }
    if (KORUNAN_DOSYA.includes(rel) || KORUNAN_KLASOR.some((k) => rel.startsWith(k))) continue;
    plan.push({ rel, data, executable: Boolean(executable) });
  }
  for (const gerekli of ['package.json', 'baslat.bat']) {
    if (!plan.some((f) => f.rel === gerekli)) throw new Error(`İndirilen ZIP bu oyunun değil (${gerekli} yok).`);
  }
  return plan;
}

/** "1.2.3" sürümlerini karşılaştırır: a < b → negatif, eşit → 0, a > b → pozitif. */
function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

/**
 * Sürüm dosyaları en sona yazılır: güncelleme yarıda kesilirse (elektrik, pencere kapatma)
 * package.json eski sürümde kalır ve "Güncelle" yeniden denendiğinde yarım dosyalar tamamlanır.
 */
const SON_YAZILAN = ['package-lock.json', 'package.json'];

/** Planı yazma sırasına dizer: önce oyun dosyaları, en sonda package-lock.json ve package.json. */
function orderPlan(plan) {
  const rank = (f) => SON_YAZILAN.indexOf(f.rel);
  return [...plan].sort((a, b) => rank(a) - rank(b));
}

/** Planı klasöre yazar; yazılan dosya sayısını döndürür. */
function writePlan(root, plan) {
  for (const { rel, data, executable } of orderPlan(plan)) {
    const target = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
    if (executable) fs.chmodSync(target, 0o755); // Windows'ta etkisiz, zararsız
  }
  return plan.length;
}

/** ZIP arabelleğini klasöre uygular: { eski, yeni, durum: 'guncellendi' | 'guncel' | 'yerel-yeni' }. */
function applyZip(root, buf) {
  const plan = planFiles(readZip(buf));
  const eski = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  const yeni = JSON.parse(plan.find((f) => f.rel === 'package.json').data.toString('utf8')).version;
  const fark = compareVersions(yeni, eski);
  if (fark === 0) return { eski, yeni, durum: 'guncel' };
  if (fark < 0) return { eski, yeni, durum: 'yerel-yeni' };
  writePlan(root, plan);
  return { eski, yeni, durum: 'guncellendi' };
}

const INDIRME_SURESI_MS = 2 * 60 * 1000;

async function main() {
  console.log('Yeni sürüm GitHub\'dan ZIP olarak indiriliyor...');
  // İnternet takılırsa sonsuza dek beklenmez (2 dakika).
  const res = await fetch(ZIP_URL, { signal: AbortSignal.timeout(INDIRME_SURESI_MS) });
  if (!res.ok) throw new Error(`GitHub'dan indirilemedi (HTTP ${res.status}).`);
  const buf = Buffer.from(await res.arrayBuffer());
  const { eski, yeni, durum } = applyZip(ROOT, buf);
  if (durum === 'guncel') console.log(`Oyun zaten güncel: sürüm ${yeni}`);
  else if (durum === 'yerel-yeni') console.log(`Bu klasördeki sürüm (${eski}) GitHub'dakinden (${yeni}) yeni; dokunulmadı.`);
  else console.log(`Oyun güncellendi: sürüm ${eski} yerine ${yeni}. Yenilikler CHANGELOG.md dosyasında.`);
}

if (require.main === module) {
  main().catch((err) => {
    const zaman = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
    console.error(`Güncelleme yapılamadı: ${zaman ? 'indirme 2 dakikada bitmedi, internet bağlantınızı kontrol edip yeniden deneyin.' : err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { readZip, planFiles, orderPlan, writePlan, compareVersions, applyZip, ZIP_URL };
