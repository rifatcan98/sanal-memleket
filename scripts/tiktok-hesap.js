'use strict';

/*
 * TikTok kullanıcı adını sorar ve .env dosyasına (TIKTOK_USERNAME) yazar. baslat.bat çağırır;
 * elle de çalışır:
 *
 *   node scripts/tiktok-hesap.js          kullanıcı adını sorar (Enter: değiştirme)
 *   node scripts/tiktok-hesap.js --bossa  yalnızca kullanıcı adı boşsa sorar
 *
 * Kullanıcı adı "@ad", "ad" ya da profil bağlantısı (https://www.tiktok.com/@ad) olarak yazılabilir.
 * .env'deki diğer satırlara (TIKTOK_SESSION_ID vb.) dokunulmaz.
 */

const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const ROOT = path.resolve(__dirname, '..');
const KEY = 'TIKTOK_USERNAME';

/** Yazılanı TikTok kullanıcı adına çevirir; geçersizse null. Boş yazı '' döner. */
function normalizeUsername(input) {
  let s = String(input || '').trim();
  if (!s) return '';
  const link = s.match(/tiktok\.com\/@([^/?#\s]+)/i);
  if (link) s = link[1];
  s = s.replace(/^@+/, '').trim();
  return /^[A-Za-z0-9._]{2,24}$/.test(s) ? s : null;
}

/**
 * .env metninde bir anahtarın değeri (yoksa ''). Yorum satırları sayılmaz. Anahtar birden çok
 * kez yazılmışsa Node gibi sonuncusu geçerlidir.
 */
function getEnvValue(text, key) {
  const all = [...String(text || '').matchAll(new RegExp(`^[ \\t]*${key}[ \\t]*=(.*?)\\r?$`, 'gm'))];
  return all.length ? all[all.length - 1][1].trim().replace(/^(["'])(.*)\1$/, '$2') : '';
}

/**
 * .env metninde anahtarı değiştirir ya da sona ekler; satır sonları (CRLF / LF) korunur.
 * Anahtarın eski kopyaları silinir, tek satır kalır (ilk yazıldığı yerde).
 */
function setEnvValue(text, key, value) {
  const src = String(text || '');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const re = new RegExp(`^[ \\t]*${key}[ \\t]*=.*$`, 'gm');
  if (re.test(src)) {
    let first = true;
    // İlk kopya yeni değerle yazılır; sonrakiler satır sonlarıyla birlikte silinir.
    return src.replace(new RegExp(`^[ \\t]*${key}[ \\t]*=.*(\\r?\\n|$)`, 'gm'), (line, end) => {
      if (!first) return '';
      first = false;
      return `${key}=${value}${end}`;
    });
  }
  const sep = src === '' || src.endsWith('\n') ? '' : eol;
  return `${src}${sep}${key}=${value}${eol}`;
}

function readEnv(envFile) {
  if (fs.existsSync(envFile)) return fs.readFileSync(envFile, 'utf8');
  const example = path.join(path.dirname(envFile), '.env.example');
  return fs.existsSync(example) ? fs.readFileSync(example, 'utf8') : '';
}

async function main(argv = process.argv.slice(2), envFile = path.join(ROOT, '.env')) {
  const text = readEnv(envFile);
  const current = normalizeUsername(getEnvValue(text, KEY)) || '';
  if (argv.includes('--bossa') && current) return;

  const rl = readline.createInterface({ input: process.stdin });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (q) => {
    process.stdout.write(q);
    const { value, done } = await lines.next();
    return done ? '' : value;
  };
  try {
    console.log('');
    console.log(current ? `Kayıtlı TikTok hesabı: @${current}` : 'TikTok kullanıcı adı henüz yazılmamış.');
    console.log('Köy, canlı yayındaki yorum, beğeni ve hediyeleri bu hesaptan dinler.');
    const hint = current ? 'Enter: aynı kalsın' : 'Enter: şimdilik boş, yalnızca simülatör';
    for (let i = 0; i < 3; i++) {
      const answer = await ask(`TikTok kullanıcı adınız (@ olmadan, ${hint}): `);
      const name = normalizeUsername(answer);
      if (name === '') {
        if (!current) console.log('Kullanıcı adı boş kaldı. Köy simülatör modunda açılır; sonra menüden yazabilirsiniz.');
        return;
      }
      if (name === null) {
        console.log('Geçersiz kullanıcı adı. Yalnızca harf, rakam, nokta ve alt çizgi olabilir (ör. koyum_tv).');
        continue;
      }
      fs.writeFileSync(envFile, setEnvValue(text, KEY, name));
      console.log(`Kaydedildi: @${name}. Köy bu hesabın canlı yayınını dinleyecek.`);
      return;
    }
    console.log('Kullanıcı adı değişmedi.');
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Kullanıcı adı kaydedilemedi: ${err.message}`);
    process.exitCode = 1;
  });
}

module.exports = { normalizeUsername, getEnvValue, setEnvValue, main };
