'use strict';
// Синхронизация без своего сервера. Устройства с одним ключом находят друг друга через открытые серверы-посредники,
// дальше данные и песни идут напрямую по WebRTC. Посредник видит только зашифрованную заявку на соединение.

const Sync = {
  key: '', other: '', copy: true, room: null, peers: new Map(), fly: new Map(), skip: new Set(), busy: null, full: false, last: 0, joined: 0,
  on: () => {},
  me: () => IOS ? (/iPhone|iPod/.test(navigator.userAgent) ? 'iPhone' : 'iPad') : /Android/.test(navigator.userAgent) ? 'Android' : 'Компьютер',
  can: () => !PREVIEW && typeof P2P !== 'undefined' && !!window.RTCPeerConnection && !!crypto.subtle,
  say() { this.on(); },

  async init() {
    const s = await DB.get('kv', 'sync').catch(() => null); if (s) Object.assign(this, { key: s.key, other: s.other, copy: s.copy, last: s.last || 0 });
    this.start(); const wake = () => { if (!document.hidden) this.wake(); };
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
  },
  store() { return DB.put('kv', { key: this.key, other: this.other, copy: this.copy, last: this.last }, 'sync'); },
  join(id, password) { return P2P.joinRoom({ appId: 'rimma-player', identity: 'none', password, maxReceiveBytes: 1024 ** 3, relayConfig: window.RIMMA_RELAYS ? { urls: window.RIMMA_RELAYS } : { redundancy: 8 } }, id); },

  /* ── связь по ключу ── */
  start() {
    if (!this.key || this.room || !this.can()) return;
    const r = this.room = this.join('sync-' + this.key.slice(0, 16), this.key.slice(16)); this.joined = Date.now();
    this.stateA = r.makeAction('state'); this.getA = r.makeAction('get', { kind: 'request' });
    this.stateA.onMessage((d, { peerId }) => this.take(d, peerId).catch(e => console.warn('sync', e)));
    this.getA.onRequest(async d => { const b = d?.what === 'art' ? await DB.get('arts', String(d.id)) : Lib.tracks.has(d?.id) && await DB.get('blobs', d.id); if (!b) throw new Error('нет файла'); return b; });
    r.onPeerJoin(({ peerId }) => { this.peers.set(peerId, { name: this.other, have: new Set(), arts: new Map() }); this.send(peerId); this.say(); });
    r.onPeerLeave(({ peerId }) => { this.peers.delete(peerId); this.say(); });
    r.onError(e => console.warn('sync', e.code, e.message)); setTimeout(() => this.say(), 20000); this.say();
  },
  async stop() { const r = this.room; this.room = null; this.peers.clear(); this.say(); if (r) await Promise.race([r.leave().catch(() => {}), new Promise(k => setTimeout(k, 1500))]); },
  async restart() { if (this.again) return; this.again = true; try { await this.stop(); this.start(); } finally { this.again = false; } },
  // iPhone рвёт соединение, когда приложение свёрнуто. При возвращении проверяем связь и подключаемся заново.
  async wake() {
    if (!this.key || !this.room || Date.now() - this.joined < 4000) return;
    for (const id of this.peers.keys()) if (await Promise.race([this.room?.ping(id).then(() => true, () => false), new Promise(k => setTimeout(k, 3000, false))])) return;
    this.restart();
  },
  async now() { this.skip.clear(); this.full = false; if (this.peers.size) { this.send(null); this.pump(); } else await this.restart(); },

  /* ── обмен ── */
  changed() { if (this.merging || !this.peers.size) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.send(null), 1000); },
  send(target) { return this.stateA?.send(JSON.stringify({ name: this.me(), ...Lib.state() }), { target }).catch(e => console.warn('sync', e)); },
  take(text, id) {   // снимки применяем строго по очереди
    return this.line = (this.line || Promise.resolve()).catch(() => {}).then(async () => {
      const d = JSON.parse(text), p = this.peers.get(id); if (!p) return;
      this.merging = true; let n = 0; try { n = await Lib.merge(d); } finally { this.merging = false; }
      p.name = String(d.name || 'Устройство').slice(0, 40); p.have = new Set(d.tracks.filter(t => t.has).map(t => t.id)); p.arts = new Map(d.tracks.filter(t => typeof t.ak === 'string').map(t => [t.id, t.ak]));
      this.other = p.name; this.last = Date.now(); this.store(); if (n) UI.refresh(); this.say(); this.pump();
    });
  },
  from(f) { for (const [id, p] of this.peers) if (f(p)) return id; },
  has(t) { return !!this.from(p => p.have.has(t.id)); },
  fetch(t) {
    if (this.fly.has(t.id)) return this.fly.get(t.id);
    const target = this.from(p => p.have.has(t.id)); if (!target) return Promise.reject(new Error('Устройство не в сети'));
    const job = (async () => {
      const data = await this.getA.request({ what: 'file', id: t.id }, { target, timeoutMs: 9e5 }), b = new Blob([data], { type: Tags.mime(t.file || '') });
      if (!b.size || t.kind === 'file' && b.size !== +t.id.split(':').pop()) throw new Error('Файл пришёл не целиком');
      if (!Lib.tracks.has(t.id)) return; await DB.put('blobs', b, t.id); t.saved = true; t.off = false; Off.stale = true; await DB.put('tracks', t);
    })().finally(() => this.fly.delete(t.id));
    this.fly.set(t.id, job); return job;
  },
  missing() { return [...Lib.tracks.values()].filter(t => t.kind === 'file' && !t.saved && !t.off && !this.skip.has(t.id) && this.has(t)); },
  async pump() {
    if (this.pumping) return; this.pumping = true; let lock = null, n = 0;
    try {
      for (const t of [...Lib.tracks.values()]) {   // сначала обложки, они маленькие
        if (t.artKey) continue; const target = this.from(p => p.arts.has(t.id)); if (!target) continue; const k = this.peers.get(target).arts.get(t.id);
        try { if (!await DB.get('arts', k)) await DB.put('arts', new Blob([await this.getA.request({ what: 'art', id: k }, { target, timeoutMs: 30000 })], { type: 'image/jpeg' }), k); Lib.arts.delete(k); t.artKey = k; await DB.put('tracks', t); n++; } catch (e) { console.warn('art', e); }
      }
      if (n) UI.refresh(); n = 0;
      for (let a; this.copy && (a = this.missing()).length;) {
        const t = a[0]; this.busy = { at: n + 1, of: n + a.length, title: t.title }; this.say(); lock ||= await navigator.wakeLock?.request('screen').catch(() => null);
        const e = await navigator.storage?.estimate?.().catch(() => null); if (e?.quota && e.quota - e.usage < +t.id.split(':').pop() + 3e7) { this.full = true; break; }
        try { await this.fetch(t); n++; } catch (x) { console.warn('file', t.title, x); if (/quota/i.test(x?.name + x?.message)) { this.full = true; break; } if (!this.peers.size) break; this.skip.add(t.id); }
        if (n % 5 === 0 || a.length === 1) UI.refresh();
      }
    } finally { this.pumping = false; this.busy = null; lock?.release?.().catch(() => {}); if (n) { this.last = Date.now(); this.store(); UI.refresh(); toast(`Скопировано: ${tr(n)}`); } this.say(); }
  },

  /* ── знакомство по коду ── */
  // Первые три знака это адрес встречи, весь код это пароль. После знакомства код не нужен: устройства хранят длинный случайный ключ.
  code() { const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', r = [], b = new Uint8Array(1); while (r.length < 9) { crypto.getRandomValues(b); if (b[0] < 248) r.push(A[b[0] % 31]); } return r.join(''); },
  tidy: s => s.toUpperCase().replace(/[^0-9A-Z]/g, ''),
  async adopt(key, other) { await this.stop(); Object.assign(this, { key, other, last: 0 }); this.skip.clear(); await this.store(); this.start(); },
  host(done) {
    const code = this.code(), key = this.key || [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, '0')).join(''), r = this.join('pair-' + code.slice(0, 3), code), a = r.makeAction('pair'); let over = false;
    const end = () => { if (!over) { over = true; clearTimeout(t); setTimeout(() => r.leave().catch(() => {}), 600); } }, t = setTimeout(() => { end(); done(null); }, 6e5);
    r.onPeerJoin(({ peerId }) => a.send({ key, name: this.me() }, { target: peerId }));
    a.onMessage(async d => { if (over || !d?.ok) return; end(); await this.adopt(key, String(d.name).slice(0, 40)); done(this.other); });
    return { code, end };
  },
  guest(code) {
    const r = this.join('pair-' + code.slice(0, 3), code), a = r.makeAction('pair');
    return new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('timeout')), 75000);
      a.onMessage(async (d, { peerId }) => { if (!/^[0-9a-f]{64}$/.test(d?.key || '')) return; clearTimeout(t); await a.send({ ok: 1, name: this.me() }, { target: peerId }).catch(() => {}); await this.adopt(d.key, String(d.name).slice(0, 40)); ok(this.other); });
    }).finally(() => setTimeout(() => r.leave().catch(() => {}), 600));
  },
  async forget() { await this.stop(); Object.assign(this, { key: '', other: '', last: 0 }); await this.store(); this.say(); },

  text() {
    if (!this.key) return IOS || /Android/.test(navigator.userAgent) ? 'Связать с компьютером' : 'Связать с телефоном';
    if (this.busy) return `Копирую ${this.busy.at} из ${this.busy.of}`;
    if (this.peers.size) return [...this.peers.values()].map(p => p.name).join(', ') + ' на связи';
    return Date.now() - this.joined < 20000 ? 'Ищу устройство' : `${this.other || 'Устройство'} не в сети`;
  },
};
