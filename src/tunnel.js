'use strict';

/*
 * Cloudflare hızlı tüneli (trycloudflare.com). TUNNEL=1 ile sunucu açılırken `cloudflared`
 * programını başlatır ve köye internetten açılabilen bir https:// adres verir. Böylece köy,
 * bilgisayarla aynı Wi-Fi'de olmasa da iPad / tabletten açılır ve TikTok uygulamasının ekran
 * paylaşımıyla yayına verilir.
 *
 * Güvenlik: tünelden gelen istekler sunucuda "uzak" sayılır (`isRemote`); internetten yalnızca
 * overlay açılır, yönetim paneli ve API kapalı kalır.
 *
 * Adres her açılışta değişir. cloudflared kapanırsa birkaç kez yeniden denenir; yeni adres
 * yönetim panelinde ve sunucu penceresinde görünür.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi;
const MAX_RETRIES = 5;

/**
 * cloudflared çıktısından tünel adresini çıkarır (yoksa null). Bir parçada birden çok adres
 * olabilir (önce api.trycloudflare.com, alt satırda köyün adresi); api adresi atlanır.
 */
function parseTunnelUrl(text) {
  for (const m of String(text || '').match(URL_RE) || []) {
    if (!/^https:\/\/api\./i.test(m)) return m.toLowerCase();
  }
  return null;
}

/** TUNNEL ortam değişkeni tüneli açıyor mu? (1, evet, true, on) */
function tunnelEnabled(value) {
  return /^(1|evet|e|true|yes|on)$/i.test(String(value || '').trim());
}

/**
 * cloudflared'ın yolu. Önce CLOUDFLARED_PATH, sonra Windows'ta winget'in kurduğu yerler
 * (kurulumdan hemen sonra PATH henüz yenilenmemiş olabilir), en sonda PATH'teki `cloudflared`.
 */
function findCloudflared(env = process.env, exists = fs.existsSync, platform = process.platform) {
  if (env.CLOUDFLARED_PATH) return env.CLOUDFLARED_PATH;
  if (platform === 'win32') {
    const dirs = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links')];
    for (const dir of dirs.filter(Boolean)) {
      for (const file of [path.join(dir, 'cloudflared', 'cloudflared.exe'), path.join(dir, 'cloudflared.exe')]) {
        if (exists(file)) return file;
      }
    }
  }
  return 'cloudflared';
}

/**
 * Tüneli başlatır. onStatus({ state, url, overlayUrl, detail, error }) her değişiklikte çağrılır.
 * state: starting · ready · retrying · missing (cloudflared kurulu değil) · error · stopped
 * Dönen nesnenin stop() metodu tüneli kapatır.
 */
function startTunnel({ port, onStatus = () => {}, logger = console, spawnFn = spawn, command = findCloudflared(), retryDelayMs = 5000 }) {
  let child = null;
  let stopped = false;
  let retries = 0;
  let timer = null;
  const target = `http://127.0.0.1:${port}`;

  const report = (patch) => onStatus({ url: null, overlayUrl: null, error: null, ...patch });

  const scheduleRetry = (reason) => {
    if (stopped) return;
    retries += 1;
    if (retries > MAX_RETRIES) {
      report({ state: 'error', detail: 'Tünel açılamadı. İnternet bağlantınızı kontrol edip köyü yeniden başlatın.', error: reason });
      logger.error(`[tünel] Açılamadı (${reason}). Köyü yeniden başlatıp tekrar deneyin.`);
      return;
    }
    report({ state: 'retrying', detail: `Tünel yeniden açılıyor (${retries}/${MAX_RETRIES})…`, error: reason });
    timer = setTimeout(run, retryDelayMs);
    if (timer.unref) timer.unref();
  };

  function run() {
    if (stopped) return;
    let found = null;
    let ended = false; // bu çalıştırma için 'error' ya da 'exit' bir kez işlenir
    const end = (fn) => (arg) => {
      if (ended) return;
      ended = true;
      child = null;
      fn(arg);
    };
    report({ state: retries ? 'retrying' : 'starting', detail: 'Tünel açılıyor…' });
    try {
      child = spawnFn(command, ['tunnel', '--no-autoupdate', '--url', target], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    } catch (err) {
      return missingOrRetry(err);
    }
    // Adres iki parçaya bölünmüş gelebilir; son satırın yarım kalan kısmı saklanır.
    let tail = '';
    const onData = (chunk) => {
      if (found) return;
      const text = tail + chunk.toString('utf8');
      tail = text.slice(-200);
      const url = parseTunnelUrl(text);
      if (!url) return;
      found = url;
      retries = 0;
      report({ state: 'ready', url, overlayUrl: `${url}/overlay/`, detail: 'Tünel açık: köy bu adresten açılır.' });
      logger.log(`[tünel] iPad / tablet adresi: ${url}/overlay/`);
      logger.log('[tünel] Yönetim panelinde bu adresin karekodu da var; iPad kamerasıyla okutabilirsiniz.');
    };
    if (child.stdout) child.stdout.on('data', onData);
    if (child.stderr) child.stderr.on('data', onData);
    child.on('error', end(missingOrRetry));
    child.on('exit', end((code) => {
      if (stopped) return;
      logger.error(`[tünel] cloudflared kapandı (çıkış kodu ${code}).`);
      scheduleRetry(`cloudflared kapandı (kod ${code})`);
    }));
  }

  function missingOrRetry(err) {
    child = null;
    if (stopped) return;
    if (err && err.code === 'ENOENT') {
      report({
        state: 'missing',
        detail: 'cloudflared kurulu değil. Windows: winget install --id Cloudflare.cloudflared · macOS: brew install cloudflared',
        error: err.message,
      });
      logger.error('[tünel] cloudflared bulunamadı. Kurulum: docs/INTERNET.md (Windows: winget install --id Cloudflare.cloudflared)');
      return;
    }
    scheduleRetry(err ? err.message : 'bilinmeyen hata');
  }

  run();

  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      if (child) {
        try {
          child.kill();
        } catch {
          /* zaten kapalı */
        }
      }
      report({ state: 'stopped', detail: 'Tünel kapalı.' });
    },
  };
}

module.exports = { startTunnel, parseTunnelUrl, tunnelEnabled, findCloudflared, MAX_RETRIES };
