'use strict';

/* baslat.bat'ın TikTok kullanıcı adını .env'ye yazan yardımcısı (scripts/tiktok-hesap.js). */

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeUsername, getEnvValue, setEnvValue } = require('../scripts/tiktok-hesap');

test('kullanıcı adı @ ile, @ olmadan ya da profil bağlantısıyla yazılabilir', () => {
  assert.equal(normalizeUsername('koyum_tv'), 'koyum_tv');
  assert.equal(normalizeUsername('  @koyum.tv '), 'koyum.tv');
  assert.equal(normalizeUsername('https://www.tiktok.com/@Koyum_TV?lang=tr'), 'Koyum_TV');
  assert.equal(normalizeUsername(''), '');
  assert.equal(normalizeUsername('   '), '');
  assert.equal(normalizeUsername('ad soyad'), null);
  assert.equal(normalizeUsername('köy'), null);
  assert.equal(normalizeUsername('a&calc'), null);
  assert.equal(normalizeUsername('x'), null);
});

test('.env: kullanıcı adı satırı değişir, diğer satırlar ve gizli bilgi olduğu gibi kalır', () => {
  const env = '# yorum TIKTOK_USERNAME=degil\r\nTIKTOK_USERNAME=\r\nTIKTOK_SESSION_ID=gizli\r\nHOST=127.0.0.1\r\n';
  assert.equal(getEnvValue(env, 'TIKTOK_USERNAME'), '');
  const out = setEnvValue(env, 'TIKTOK_USERNAME', 'koyum_tv');
  assert.equal(out, '# yorum TIKTOK_USERNAME=degil\r\nTIKTOK_USERNAME=koyum_tv\r\nTIKTOK_SESSION_ID=gizli\r\nHOST=127.0.0.1\r\n');
  assert.equal(getEnvValue(out, 'TIKTOK_USERNAME'), 'koyum_tv');
  assert.equal(getEnvValue('TIKTOK_USERNAME="@ad"\n', 'TIKTOK_USERNAME'), '@ad');
});

test('.env: satır yoksa sona eklenir', () => {
  assert.equal(setEnvValue('HOST=127.0.0.1', 'TIKTOK_USERNAME', 'ad'), 'HOST=127.0.0.1\nTIKTOK_USERNAME=ad\n');
  assert.equal(setEnvValue('', 'TIKTOK_USERNAME', 'ad'), 'TIKTOK_USERNAME=ad\n');
});

test('.env\'de kullanıcı adı iki kez yazılmışsa Node gibi sonuncusu okunur, kayıtta tek satıra iner', () => {
  const text = 'TIKTOK_USERNAME=eski\r\nPORT=3000\r\nTIKTOK_USERNAME=\'yeni\'\r\n';
  assert.equal(getEnvValue(text, 'TIKTOK_USERNAME'), 'yeni');
  const out = setEnvValue(text, 'TIKTOK_USERNAME', 'son');
  assert.equal(out, 'TIKTOK_USERNAME=son\r\nPORT=3000\r\n');
  assert.equal(getEnvValue(out, 'TIKTOK_USERNAME'), 'son');
});
