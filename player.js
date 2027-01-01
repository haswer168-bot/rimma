'use strict';
// Звук. Два элемента <audio>: обычный и «с эквалайзером» (через Web Audio).
// На iPhone обычный играет с заблокированным экраном, а Web Audio в фоне может замолчать, поэтому пути разделены.

const BANDS = [60, 150, 400, 1000, 2400, 6000, 10000, 15000];
const PRESETS = { flat: ['Ровно', [0, 0, 0, 0, 0, 0, 0, 0]], bass: ['Бас', [7, 5, 2, 0, 0, 0, 1, 1]], rock: ['Рок', [5, 3, -1, -2, 1, 3, 4, 4]], electro: ['Электроника', [6, 4, 0, -2, 1, 2, 4, 5]], vocal: ['Голос', [-4, -2, 1, 4, 4, 2, 0, -1]], night: ['Ночь', [-6, -3, 0, 1, 1, -1, -3, -5]], bright: ['Ярче', [0, 0, 0, 1, 2, 4, 5, 5]] };

const P = {
  queue: [], order: [], tag: '', mono: false, i: -1, cur: null, want: false, busy: false, token: 0, fails: 0,
  shuffle: false, repeat: 'off', fx: !IOS, eq: Array(8).fill(0), preset: 'flat', rate: 1, vol: 1, sleepAt: 0, sleepEnd: false,
  on: { change() {}, tick() {}, say() {} },

  init() {
    this.plain = this.make(); this.fxEl = this.make(); this.fxEl.crossOrigin = 'anonymous'; this.yt = this.wire(new YtEl()); this.el = this.plain;
    // iPhone разрешает звук только после касания: первым касанием «открываем» оба элемента тишиной
    const v = new DataView(new ArrayBuffer(244)); [...'RIFF'].forEach((c, i) => v.setUint8(i, c.charCodeAt(0))); v.setUint32(4, 236, true); [...'WAVEfmt '].forEach((c, i) => v.setUint8(8 + i, c.charCodeAt(0)));
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); [...'data'].forEach((c, i) => v.setUint8(36 + i, c.charCodeAt(0))); v.setUint32(40, 200, true);
    const quiet = URL.createObjectURL(new Blob([v.buffer], { type: 'audio/wav' }));
    if (IOS) document.addEventListener('click', () => { for (const e of [this.plain, this.fxEl]) if (!e.getAttribute('src')) { e.src = quiet; e.play().then(() => { if (e.src === quiet) { e.pause(); e.removeAttribute('src'); } }).catch(() => {}); } }, { capture: true, once: true });
    this.quiet = quiet;
    const M = navigator.mediaSession;
    if (M) for (const [k, f] of Object.entries({ play: () => this.play(), pause: () => this.pause(), previoustrack: () => this.prev(), nexttrack: () => this.next(), seekto: d => this.seek(d.seekTime) })) try { M.setActionHandler(k, f); } catch { /* не поддерживается */ }
    addEventListener('pagehide', () => this.store()); document.addEventListener('visibilitychange', () => { this.dim(); if (document.hidden) this.store(); else if (this.want && this.ctx?.state !== 'running') this.ctx?.resume?.().catch(() => {}); });
  },
  make() {
    const e = new Audio(); e.preload = 'auto'; return this.wire(e);
  },
  wire(e) {
    const mine = f => () => { if (e === this.el && this.cur && e.src !== this.quiet) f(); };
    e.addEventListener('ended', mine(() => this.ended()));
    e.addEventListener('error', mine(() => { if (e.getAttribute('src')) this.error(); }));
    e.addEventListener('playing', mine(() => { if (e === this.yt) { this.want = true; Bg.arm(); } this.busy = false; this.fails = 0; this.say(); }));
    e.addEventListener('waiting', mine(() => { this.busy = true; this.say(); }));
    e.addEventListener('pause', mine(() => { if (e.paused && !e.ended && this.want && !this.swap) { this.want = false; this.say(); } }));
    e.addEventListener('loadedmetadata', mine(() => { if (isFinite(e.duration) && !this.cur.duration && (this.cur.kind !== 'song' || e === this.yt)) { this.cur.duration = e.duration; if (Lib.tracks.has(this.cur.id)) DB.put('tracks', this.cur); } this.say(); }));
    e.addEventListener('timeupdate', mine(() => this.tick()));
    return e;
  },
  band(c, i) { const b = c.createBiquadFilter(); b.type = i === 0 ? 'lowshelf' : i === 7 ? 'highshelf' : 'peaking'; b.frequency.value = BANDS[i]; b.Q.value = 1; return b; },
  graph() {
    if (this.ctx) return true;
    try {
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
      let n = this.ctx.createMediaElementSource(this.fxEl); this.pre = this.ctx.createGain(); n.connect(this.pre); n = this.pre;
      if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* старый iOS */ }
      this.filters = BANDS.map((f, i) => { const b = this.band(this.ctx, i); n.connect(b); n = b; return b; }); this.down = this.ctx.createGain(); this.down.channelCountMode = 'explicit'; this.down.channelCount = this.mono ? 1 : 2; n.connect(this.down); n = this.down;
      this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = .78; n.connect(this.an); this.an.connect(this.ctx.destination);
      this.applyEq(); return true;
    } catch (e) { console.warn(e); this.fx = false; return false; }
  },
  applyEq() {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const g = Eq.gains(this.eq); this.filters.forEach((b, i) => b.gain.setTargetAtTime(g[i], t, .03));
    this.pre.gain.setTargetAtTime(10 ** (-Math.max(0, ...this.eq) / 20), t, .03);   // запас, чтобы подъём полос не хрипел
  },
  setEq(eq, preset = '') { this.eq = [...eq]; this.preset = preset; this.applyEq(); this.store(); },
  setMono(v) { this.mono = v; if (this.down) this.down.channelCount = v ? 1 : 2; if (v && !this.fx) this.setFx(true); this.store(); this.say(); },
  // iPhone глушит обработанный звук, когда гаснет экран. Переходим на обычный звук, а с экраном возвращаем эквалайзер.
  dim() { if (!IOS || !this.want || !this.cur || this.live) return; if (document.hidden ? this.el === this.fxEl : this.fx && this.el === this.plain && !this.cur.noFx && this.cur.kind !== 'hit') this.load(true, this.time()); },
  setFx(v) { this.fx = v; if (this.cur) { this.cur.noFx = false; const pos = this.time(); this.load(this.want, pos); } this.store(); this.say(); },

  get live() { return this.cur?.kind === 'radio' || this.el.duration === Infinity; },
  time() { return this.el.currentTime || 0; },
  dur() { return isFinite(this.el.duration) && this.el.duration ? this.el.duration : this.cur?.duration || 0; },
  say() { this.media(); this.on.change(); },
  tick() {
    this.on.tick(); const now = Date.now(); if (!this.counted && this.want && !this.live && this.time() > Math.min(30, (this.dur() || 60) / 2)) { this.counted = true; Plays.add(this.cur); if (Wave.on) Wave.tell(this.cur, .15); }
    if (this.sleepAt && now > this.sleepAt) { this.sleepAt = 0; this.pause(); this.on.say('Таймер сна: музыка на паузе'); }
    if (now - (this.saved || 0) > 10000) { this.saved = now; this.store(); }
  },

  // Отрывок из чарта: играет поверх очереди, а когда закончится, возвращает прежнюю музыку на то же место
  peek(t) { const b = this.cur && this.cur.kind !== 'hit' ? { queue: this.queue, order: this.order, i: this.i, pos: this.live ? 0 : this.el.getAttribute('src') ? this.time() : this.resumeAt || 0, want: this.want } : this.back; this.playList([t], 0, true); this.back = b; },
  unpeek() { const b = this.back; this.back = null; if (!b) { this.want = false; return this.say(); } Object.assign(this, { queue: b.queue, order: b.order, i: b.i, cur: b.queue[b.i] }); return this.load(b.want, b.pos); },
  playList(tracks, at = 0, peek = false) {
    const t = tracks[at]; if (!t) return; Bg.drop(); this.tag = ''; this.only = peek ? t : null; this.back = null; if (t.kind === 'ext') return void Ext.start(t, tracks);
    this.order = tracks.slice(Math.max(0, at - 200), at + 400); this.queue = [...this.order]; this.i = this.queue.indexOf(t);
    if (this.shuffle) this.mix(); this.fails = 0; this.start();
  },
  mix() { const c = this.queue[this.i], r = this.queue.filter((_, i) => i !== this.i); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } this.queue = c ? [c, ...r] : r; this.i = c ? 0 : -1; },
  setShuffle(v) { this.shuffle = v; if (v) this.mix(); else { const c = this.cur, extra = this.queue.filter(t => !this.order.includes(t)); this.queue = [...this.order, ...extra]; this.i = this.queue.indexOf(c); } this.say(); this.store(); },
  addNext(t) { if (!this.cur) return this.playList([t]); this.queue.splice(this.i + 1, 0, t); this.say(); },
  addLast(t) { if (!this.cur) return this.playList([t]); this.queue.push(t); this.say(); },
  dropAt(n) { if (n === this.i) return; this.queue.splice(n, 1); if (n < this.i) this.i--; this.say(); },
  jump(n) { if (this.queue[n]) { this.i = n; this.fails = 0; this.start(); } },
  start(pos) { this.keepPos(); this.cur = this.queue[this.i]; return this.load(true, pos); },
  keepPos() { const t = this.cur; if (t?.kind === 'podcast' && Lib.tracks.has(t.id)) { const d = this.dur(), c = this.time(); if (c > 5) { t.pos = d && c > d - 20 ? 0 : c; t.pt = Date.now(); DB.put('tracks', t); Sync.changed(); } } },

  async load(play, pos) {
    const t = this.cur, k = ++this.token; if (!t) return;
    this.want = play; this.busy = play; this.swap = true; this.counted = false; this.el.pause(); this.say();
    // Свой файл этой песни важнее сети: играет без интернета, в фоне и с эквалайзером
    const own = this.only === t ? null : Off.file(t); let src = own ? await Lib.src(own).catch(() => null) : ''; if (k !== this.token) return;
    if (!src && !t.saved && !navigator.onLine && t.kind !== 'demo' && !Sync.has(t)) return this.fail('Нет интернета, а этой песни нет на устройстве');
    if (!src && t.kind === 'hit' && this.only !== t) {   // песня из чарта: находим её на YouTube и дальше играем уже её
      const y = await Yt.song(t).catch(() => null); if (k !== this.token) return;
      if (y) { const o = this.order.indexOf(t); this.queue[this.i] = y; if (o >= 0) this.order[o] = y; this.cur = y; return this.load(play, pos); }
      this.short();
    }
    if (!src && t.kind === 'song') {   // песня из альбома, микса или Spotify: остаётся собой, на YouTube берём только звук
      const y = await Yt.song(t).catch(() => null); if (k !== this.token) return;
      if (y) { if (!t.art && y.art) { t.art = y.art; if (Lib.tracks.has(t.id)) DB.put('tracks', t); } }
      else { if (!t.url) await Alb.preview(t).catch(() => {}); if (k !== this.token) return; if (!t.url) return this.fail(Yt.has ? 'Песня не нашлась' : 'Нужен ключ YouTube, он вставляется в настройках'); this.short(); }
    }
    src ||= await Lib.src(t); if (k !== this.token) return;
    if (!src && Sync.has(t)) { src = await Sync.fetch(t).then(() => Lib.src(t), () => null); if (k !== this.token) return; }   // песня на связанном устройстве: берём её оттуда
    if (!src) return this.fail(Sync.key ? 'Песня на другом устройстве. Открой RIMMA и там, она скопируется сама' : 'Этого файла нет на устройстве. Добавь его в медиатеку ещё раз');
    const yt = src.startsWith('yt:'), fx = !yt && this.fx && !t.noFx && !(IOS && document.hidden) && this.graph(), el = yt ? this.yt : fx ? this.fxEl : this.plain;
    if (el !== this.el) { this.el.removeAttribute('src'); this.el.load(); this.el = el; }
    el.src = src; el.volume = this.vol; el.defaultPlaybackRate = el.playbackRate = t.kind === 'radio' ? 1 : this.rate;
    const at = pos ?? (t.kind === 'podcast' ? t.pos : 0);
    this.saved = Date.now() - 9000;   // новую песню запоминаем через секунду после старта, не через десять
    if (at && yt) el.currentTime = at; else if (at) el.addEventListener('loadedmetadata', () => { if (k === this.token && isFinite(el.duration)) el.currentTime = at; }, { once: true });
    this.swap = false; if (play) this.play(); else this.say();
    const nx = this.queue[this.i + 1]; if (['hit', 'song'].includes(nx?.kind) && Yt.ok && !this.only && !Off.can(nx)) setTimeout(() => { if (k === this.token) Yt.song(nx).catch(() => {}); }, 5000); if (Off.can(nx)) Lib.src(Off.file(nx)); Wave.feed();   // следующий файл открываем заранее: в фоне на это может не хватить времени
  },
  short() { this.on.say(!Yt.has ? 'Играю отрывок. Чтобы песни звучали целиком, вставь ключ YouTube в настройках' : Ext.ytOff ? 'Лимит YouTube на сегодня кончился, играю отрывок' : 'Целиком песня не нашлась, играю отрывок'); },
  // Экран гаснет: без единой паузы на загрузку переходим на песню, которую Bg приготовил заранее
  hand(list, src) { this.token++; this.swap = false; this.yt.pause(); this.yt.removeAttribute('src'); const e = this.el = this.plain; if (e.getAttribute('src') !== src) e.src = src; e.volume = this.vol; e.playbackRate = list[0].kind === 'radio' ? 1 : this.rate; Object.assign(this, { only: null, back: null, order: [...list], queue: [...list], tag: '', i: 0, cur: list[0], want: true, busy: true, counted: false, fails: 0 }); e.play().catch(() => { this.want = this.busy = false; this.say(); }); this.say(); },
  take(b) { Object.assign(this, { queue: b.queue, order: b.order, i: b.i, cur: b.queue[b.i], tag: b.tag || '', fails: 0 }); return this.load(true, b.pos); },
  play() {
    if (!this.cur) return; if (!this.el.getAttribute('src')) return this.load(true, this.resumeAt);
    this.want = true; if (this.el === this.fxEl) this.ctx.resume().catch(() => {});
    this.el.play().catch(e => { if (e.name === 'NotAllowedError') { this.want = this.busy = false; this.say(); } }); this.say();
  },
  pause() { this.want = this.busy = false; this.el.pause(); this.keepPos(); this.store(); this.say(); },
  toggle() { this.want ? this.pause() : this.play(); },
  seek(s) { if (this.live || !this.cur) return; const d = this.dur(); if (!this.el.getAttribute('src')) { this.resumeAt = s; } else this.el.currentTime = Math.max(0, Math.min(s, d ? d - .25 : s)); this.media(); this.on.tick(); this.saved = Date.now() - 9000; },
  next() { if (Wave.on && this.want && this.time() < 30) Wave.tell(this.cur, -.5); const n = this.i + 1 < this.queue.length ? this.i + 1 : this.repeat === 'all' || Bg.back ? 0 : -1; if (n >= 0) this.step(n); else if (Wave.on) Wave.feed(true).then(ok => ok && this.next()); },
  step(n) { if (!navigator.onLine && !Off.can(this.queue[n])) { const j = this.queue.findIndex((t, i) => i > n && Off.can(t)); if (j < 0) { this.want = false; this.on.say('Дальше в очереди только песни из интернета'); return this.say(); } n = j; } const go = () => { this.i = n; this.fails = 0; this.start(0); }; if (Bg.phone && document.hidden && !Bg.can(this.queue[n])) return void Bg.skip(n).then(ok => ok || go()); go(); },
  prev() { if (this.time() > 4 && !this.live || this.i <= 0) return this.seek(0); this.i--; this.start(); },
  ended() {
    if (this.cur.kind === 'hit' && (this.only || !Yt.ok)) return this.unpeek();
    if (this.cur.kind === 'podcast') { this.cur.pos = 0; this.cur.pt = Date.now(); }
    if (this.sleepEnd) { this.sleepEnd = false; this.want = false; this.on.say('Таймер сна: трек закончился'); return this.say(); }
    if (this.repeat === 'one') { this.el.currentTime = 0; return this.play(); }
    if (this.i + 1 < this.queue.length) return this.step(this.i + 1);
    if ((this.repeat === 'all' || Bg.back) && this.queue.length) return this.step(0);
    if (Wave.on) return void Wave.feed(true).then(ok => { if (ok) this.step(this.i + 1); else { this.want = false; this.say(); } });
    this.want = false; this.say();
  },
  error() {
    const t = this.cur;
    if (this.el === this.yt) { const y = t.kind === 'song' ? Yt.got.get(t.id) : t; if (y?.alts?.length) { y.vid = y.alts.shift(); return this.load(this.want); } if (t.kind === 'song') { Yt.got.set(t.id, null); return this.load(this.want); } return this.fail('YouTube не даёт играть эту песню на других сайтах'); }
    if (this.el === this.fxEl && !t.saved && !t.noFx) { t.noFx = true; return this.load(this.want, this.time()); }   // сервер не пускает обработку звука: играем без неё
    this.fail(t.saved ? 'Браузер не умеет играть этот формат' : t.kind === 'radio' ? 'Станция не отвечает, попробуй другую' : 'Трек не загрузился, попробуй ещё раз');
  },
  fail(msg) {
    this.swap = false; this.busy = false; const go = navigator.onLine && this.want && this.cur.kind !== 'radio' && ++this.fails < 3 && this.i + 1 < this.queue.length;
    this.on.say(`${this.cur.title}: ${msg}`); this.want = false; this.say(); if (go) { this.i++; this.start(); }
  },
  setRate(r) { this.rate = r; if (!this.live) this.el.defaultPlaybackRate = this.el.playbackRate = r; this.store(); this.say(); },
  setVol(v) { this.vol = v; this.el.volume = v; },

  async media() {
    const M = navigator.mediaSession, t = this.cur; if (!M) return;
    M.playbackState = t ? this.want ? 'playing' : 'paused' : 'none';
    if (t && this.shown !== t.id + t.title) { this.shown = t.id + t.title; const a = await Lib.art(t); if (this.cur === t) M.metadata = new MediaMetadata({ title: t.title, artist: t.artist || '', album: t.album || '', artwork: a ? [{ src: a, sizes: '512x512' }] : [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] }); }
    const d = this.dur(); try { M.setPositionState?.(t && d && !this.live ? { duration: d, position: Math.min(this.time(), d), playbackRate: this.rate } : undefined); } catch { /* ранний вызов */ }
  },
  store() {
    if (this.cur?.kind === 'hit') return Promise.resolve();   // отрывок не должен вытеснить запомненную очередь
    const { shuffle, repeat, fx, eq, preset, rate, vol, i } = this, a = Math.max(0, i - 50);
    return DB.put('kv', { queue: this.queue.slice(a, a + 300).map(t => ({ ...t })), i: i - a, pos: this.live ? 0 : this.el.getAttribute('src') ? this.time() : this.resumeAt || 0, shuffle, repeat, fx, eq, preset, rate, vol, mono: this.mono, tag: this.tag }, 'state').catch(() => {});
  },
  async restore() {
    const s = await DB.get('kv', 'state').catch(() => null); if (!s) return;
    Object.assign(this, { shuffle: s.shuffle, repeat: s.repeat, fx: s.fx, eq: s.eq, preset: s.preset, rate: s.rate, vol: s.vol, mono: !!s.mono, tag: s.tag || '' });
    this.queue = s.queue.map(t => Lib.tracks.get(t.id) || Lib.note({ ...t, saved: false })); this.order = [...this.queue]; this.i = s.i; this.cur = this.queue[s.i] || null; this.resumeAt = s.pos;
  },
};
