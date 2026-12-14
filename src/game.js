'use strict';

const village = require('./village');

/**
 * Oyun motoru: durum + kayıt + yayın. Kaynaklardan (TikTok, simülatör)
 * gelen olayları köye işler, sonucu overlay'lere gönderir.
 */
class Game {
  constructor({ config, store, broadcast, logger = console }) {
    this.config = config;
    this.store = store;
    this.broadcast = broadcast;
    this.logger = logger;
    this.state = store.load();
    this.timers = [];
  }

  start() {
    // Oyun kapalıyken kapanış saati geçtiyse hafta hemen kapanır.
    this.autoCloseWeek();
    this.timers.push(setInterval(() => this.emit(village.tick(this.state)), 1000));
    this.timers.push(
      setInterval(() => {
        const removed = village.pruneVillagers(this.state, this.config);
        if (removed.length) this.emit([{ type: 'villagers_left', uids: removed }]);
        this.autoCloseWeek();
      }, 60 * 1000),
    );
  }

  stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
    try {
      this.store.saveNow();
    } catch (err) {
      // Kapanışta dosya kilitliyse bir önceki kayıt diskte durur; kapanış hatasız tamamlanır.
      this.logger.error('[kayıt] Kapanışta köy kaydedilemedi, son kayıt korunuyor:', err.message);
    }
  }

  snapshot() {
    return village.snapshot(this.state, this.config);
  }

  emit(events) {
    if (!events || events.length === 0) return;
    this.store.scheduleSave();
    this.broadcast({ events, snapshot: this.snapshot() });
  }

  /** Yorum / beğeni / hediye öncesi: uzun aradan sonra yeni yayın sayılır, son etkinlik zamanı işlenir. */
  activity(now = Date.now()) {
    this.emit(village.autoSession(this.state, {}, now));
    village.markSession(this.state, now);
  }

  /** TikTok'ta bir canlı yayın odasına bağlanıldı; yeni odaysa yayın sayaçları sıfırlanır. */
  liveRoom(roomId) {
    this.emit(village.autoSession(this.state, { roomId }));
  }

  chat(payload) {
    this.activity();
    this.emit(village.handleChat(this.state, this.config, payload));
  }

  like(payload) {
    this.activity();
    this.emit(village.handleLike(this.state, this.config, payload));
  }

  gift(payload) {
    this.activity();
    this.emit(village.handleGift(this.state, this.config, payload));
  }

  closeWeek() {
    const events = village.closeWeek(this.state);
    this.state.lastAutoClose = this.weekKey(new Date());
    this.emit(events);
    return events;
  }

  startDugun() {
    this.emit(village.startDugun(this.state, this.config));
  }

  /** Overlay'in saat, gece karanlığı ve efekt ayarlarını değiştirir. */
  setView(patch) {
    const events = village.setView(this.state, patch);
    this.emit(events);
    return this.state.view;
  }

  /** Yayıncı hediyesi: ödeme olmadan ev verir ya da evi büyütür. */
  giveHouse(payload) {
    this.emit(village.giveHouse(this.state, this.config, payload));
  }

  /** Yayıncı / panel işlemi: ödeme olmadan istenen yapıyı veya süsü kurar. */
  giveBuilding(payload) {
    this.emit(village.giveBuilding(this.state, this.config, payload));
  }

  /** Köylünün kadın/erkek modelini değiştirir. */
  setLook(payload) {
    this.emit(village.setLook(this.state, payload));
  }

  /** Evi olan izleyicinin çatı rengini değiştirir. */
  setRoofColor(payload) {
    this.emit(village.setRoofColor(this.state, payload));
  }

  /** Yayın istatistiklerini sıfırlar (yayına başlarken). */
  startSession() {
    this.emit(village.startSession(this.state));
  }

  /** Yayın sonu özetini overlay'de gösterir. */
  showSummary() {
    const summary = village.sessionSummary(this.state);
    this.emit([{ type: 'summary', summary }]);
    return summary;
  }

  hideSummary() {
    this.emit([{ type: 'summary_hide' }]);
  }

  /** Test için: hafta kapanmasını beklemeden birini muhtar yapar. */
  setMuhtar({ uid, nick }) {
    const id = String(uid || '').trim();
    if (!id) throw new Error('uid gerekli');
    const name = village.cleanName(nick || id) || id;
    this.state.muhtar = { uid: id, nick: name, week: this.state.week.number, since: Date.now() };
    this.emit([{ type: 'muhtar', uid: id, nick: name, week: this.state.week.number }]);
  }

  exportState() {
    return this.state;
  }

  reset() {
    this.state = village.createState(this.config);
    this.store.state = this.state;
    this.emit([{ type: 'reset' }]);
  }

  weekKey(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-H${week}`;
  }

  /** Haftanın en son planlanmış kapanış anı (now ya da öncesi): dayOfWeek günü, saat hour:00. */
  lastScheduledClose(now, rule) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(rule.hour) || 0, 0, 0, 0);
    d.setDate(d.getDate() - ((now.getDay() - Number(rule.dayOfWeek) + 7) % 7));
    if (d > now) d.setDate(d.getDate() - 7);
    return d;
  }

  /**
   * Ayarlarda açıksa haftayı belirtilen gün ve saatte otomatik kapatır. Oyun o saatte kapalıysa
   * (ör. Pazar 20:30'da kapatılıp Pazartesi açıldıysa) gecikmiş kapanış açılışta yapılır.
   * Hafta zaten planlanan andan sonra başladıysa (elle kapatıldıysa ya da yeni köyse) bir şey yapılmaz.
   */
  autoCloseWeek(now = new Date()) {
    const rule = this.config.weeklyClose;
    if (!rule || !rule.enabled) return;
    const due = this.lastScheduledClose(now, rule);
    const key = this.weekKey(due);
    if (this.state.lastAutoClose === key) return;
    if ((Number(this.state.week.startedAt) || 0) >= due.getTime()) return;
    const late = now.getTime() - due.getTime() > 60 * 60 * 1000;
    this.logger.log(`[oyun] Hafta otomatik kapatılıyor (${key})${late ? ' — gecikmiş kapanış' : ''}`);
    this.closeWeek();
    this.state.lastAutoClose = key;
  }
}

module.exports = { Game };
