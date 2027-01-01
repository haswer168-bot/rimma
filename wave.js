'use strict';
// Волна: бесконечная музыка. Берёт твоих артистов и похожих на них, учится на лайках и пропусках, сама добавляет песни в очередь.
const Wave = {
  s: { mood: 'any', mix: 'all', w: {}, seen: [] }, busy: false, ready: null, bare: false,
  moods: { any: 'Любая', up: 'Бодрая', calm: 'Спокойная', sad: 'Грустная', party: 'Для вечеринки', night: 'Ночная' }, mixes: { mine: 'Мои артисты', all: 'Вперемешку', new: 'Новое для меня' },
  words: { up: ['для тренировки', 'workout'], calm: ['спокойные', 'chill'], sad: ['грустные', 'sad'], party: ['вечеринка', 'party'], night: ['ночь', 'night drive'] },
  au: { up: 'Energizing,Fiery,Aggressive,Empowering,Excited,Defiant', calm: 'Peaceful,Easygoing,Tender,Cool,Sophisticated', sad: 'Melancholy,Yearning,Sentimental,Brooding', party: 'Upbeat,Excited,Rowdy,Energizing', night: 'Cool,Brooding,Sensual,Serious,Gritty' },
  en: { 'Хип-хоп': 'hip hop', 'Поп': 'pop', 'Рок и метал': 'rock', 'Инди': 'indie', 'Электроника': 'electronic', 'Фонк': 'phonk' },
  get on() { return P.tag === 'wave'; },
  async init() { const s = await DB.get('kv', 'wave').catch(() => null); if (s) this.s = { ...this.s, ...s }; },
  save() { return DB.put('kv', this.s, 'wave').catch(() => {}); },
  // Жанры твоих артистов, самые частые первыми
  taste() { const n = {}; for (const a of Who.chosen()) for (const [g, s] of Object.entries(Who.groups)) if (s.split('|').some(x => Who.id(x.split('=')[0]) === a.k)) n[g] = (n[g] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a]); },

  // Настроение узнаём по плейлистам, которые люди собрали в Deezer: кто в «грустный русский рэп» встречается, тот и грустный
  async feel() {
    const m = this.s.mood; if (m === 'any') return null; const g = this.taste().slice(0, 2), key = `mood:${m}:${g.join()}`, old = await DB.get('kv', key).catch(() => null); if (old && Date.now() - old.at < 7 * 864e5) return old;
    const [ru, en] = this.words[m], qs = (g.length ? g : ['Русский поп']).map(x => /^Русск/.test(x) ? `${x.toLowerCase()} ${ru}` : `${this.en[x] || x} ${en}`), d = { arts: {}, songs: [], at: Date.now() };
    await Promise.all(qs.map(async q => { try { const l = (await Who.dz('search/playlist', { q, limit: 8 })).filter(x => x.nb_tracks > 14 && x.nb_tracks < 500).slice(0, 3); for (const t of (await Promise.all(l.map(x => Who.dz(`playlist/${x.id}/tracks`, { limit: 100 }).catch(() => [])))).flat()) { if (!t.artist?.name) continue; const k = Who.id(t.artist.name), a = d.arts[k] ||= { name: t.artist.name, n: 0 }; a.n++; d.songs.push(k + '|' + Who.id(Ext.plain(t.title))); } } catch (e) { console.warn('mood', e); } }));
    if (!d.songs.length) return null; await DB.put('kv', d, key).catch(() => {}); return d;
  },

  sid: t => Who.id(t.artist) + '|' + Who.id(Ext.plain(t.title)),
  // Случайный выбор, где вес это шанс
  draw1(l) { let r = Math.random() * l.reduce((a, x) => a + x.w, 0); return l.find(x => (r -= x.w) <= 0) || l.at(-1); },
  fresh(l) { const s = new Set(this.s.seen), f = l.filter(t => !s.has(this.sid(t))); return f.length ? f : l; },
  spread(l) { for (let i = 1; i < l.length; i++) if (l[i].artist === l[i - 1].artist) { const j = l.findIndex((t, n) => n > i && t.artist !== l[i].artist); if (j > 0) [l[i], l[j]] = [l[j], l[i]]; } return l; },

  // Следующая порция. quiet: только то, что уже известно, без единого поиска на YouTube.
  async more(n = 8, quiet = false) {
    if (!navigator.onLine) return this.local(n); const m = await this.feel(), { mix, w } = this.s, c = Who.chosen(), mine = new Set(c.map(a => a.k)), pool = new Map(), add = (a, x) => { const o = pool.get(a.k); pool.set(a.k, { a, w: (o?.w || 0) + x }); }; this.lost = this.s.mood !== 'any' && !m;
    if (mix !== 'new') c.forEach(a => add(a, 3));
    if (mix !== 'mine') { for (const l of await Promise.all(Mixes.pick(c, 3, Math.random).map(a => Who.like(a).catch(() => [])))) l.slice(0, 12).forEach(a => mine.has(a.k) || add(a, .7)); if (m) for (const x of Object.values(m.arts)) if (x.n > 1 && !mine.has(Who.id(x.name))) add(Who.card({ name: x.name }), .4); }
    if (!pool.size) for (const g of Mixes.pick(Object.values(Who.groups), 3, Math.random)) g.split('|').slice(0, 8).forEach(x => add(Who.card({ name: x.split('=')[0] }), 1));
    const have = new Set((await DB.keys('kv').catch(() => [])).filter(k => String(k).startsWith('yt:')).map(k => k.slice(3))), last = new Set(P.queue.slice(-4).map(t => Who.id(t.artist || ''))); let l = [...pool.values()].map(x => ({ ...x, w: x.w * 2 ** (w[x.a.k] || 0) * (m ? m.arts[x.a.k] ? 1 + Math.min(4, m.arts[x.a.k].n) : .25 : 1) * (last.has(x.a.k) ? .08 : 1) })), pay = quiet || !Yt.ok ? 0 : have.size < 5 ? 4 : 2; const who = [], tone = m ? l.filter(x => m.arts[x.a.k]) : []; if (tone.length > 1) l = tone;   // настроение выбрано: берём только тех, кто в нём встречается
    while (who.length < 5 && l.length) { const x = this.draw1(l); l = l.filter(y => y !== x); if (!have.has(x.a.k) && pay-- <= 0) { l = l.filter(y => have.has(y.a.k)); continue; } who.push(x.a); }
    const hit = new Set(m?.songs || []), out = (await Promise.all(who.map(async a => { const s = this.fresh((await Mixes.songs(a).catch(() => [])).filter(t => t.kind === 'yt').slice(0, 25)); return s.map((t, i) => [(hit.has(this.sid(t)) ? 2 : 0) + Math.random() - i / 60, t]).sort((x, y) => y[0] - x[0]).slice(0, Math.max(2, Math.ceil(n / who.length))).map(x => x[1]); }))).flat();
    if (mix !== 'new') { const s = new Set(this.s.seen.slice(-120)), k = [...Lib.tracks.values()].filter(t => t.liked && !['artist', 'ext', 'radio', 'podcast'].includes(t.kind) && !s.has(this.sid(t)) && (!m || hit.has(this.sid(t)) || m.arts[Who.id(t.artist)]) && (['yt'].includes(t.kind) || Bg.can(t) || !quiet)); out.push(...Mixes.pick(k, 2, Math.random)); }
    if (!out.length && !(quiet && Yt.ok) || out.length < n / 2 && !Yt.ok) out.push(...await this.free(n - out.length)); const seen = new Set(); return this.mark(this.spread(Mixes.pick(out, 99, Math.random).filter(t => !seen.has(this.sid(t)) && seen.add(this.sid(t)))).slice(0, n));
  },
  mark(l) { this.s.seen = [...this.s.seen, ...l.map(t => this.sid(t))].slice(-400); this.save(); return l; },
  moody(l) { const m = (this.au[this.s.mood] || '').split(','), f = l.filter(t => m.includes(t.mood)); return f.length > 3 ? f : l; },
  async free(n) { return Mixes.pick(this.fresh(this.moody(await Bg.open().catch(() => []))), n, Math.random); },   // ключа нет или лимит кончился: открытая музыка Audius
  local(n) { return this.mark(this.spread(Mixes.pick(this.fresh(this.moody(Off.songs())), n, Math.random))); },

  warm() { const k = this.key(); if (this.ready?.k !== k && !this.on && !this.busy) this.ready = { k, l: this.more(8, true).catch(() => []) }; },   // первая порция готова заранее, чтобы звук пошёл сразу по нажатию
  key() { return [this.s.mood, this.s.mix, navigator.onLine, Who.chosen().length].join(); },
  async start() {
    if (this.on) return P.toggle(); if (this.busy) return; this.busy = true; this.card(); let l = [];
    try { if (this.ready?.k === this.key()) l = await this.ready.l; this.ready = null; if (l.length < 2) l = await this.more(8); } catch (e) { console.warn('wave', e); } this.busy = false;
    if (!l.length) { this.card(); return toast(navigator.onLine ? 'Волна не собралась. Проверь интернет и попробуй ещё раз' : 'Без интернета волне нужны песни на устройстве'); } if (Ext.cur) Ext.close(); P.shuffle = false; P.repeat = 'off'; P.playList(l); P.tag = 'wave'; if (this.lost) toast('Настроение сейчас не определить, играю любую волну'); UI.sync();
  },
  async feed(now) {
    if (!this.on || this.busy || !now && P.i < P.queue.length - 4) return false; this.busy = true; try { const q = P.queue, l = await this.more(6); if (this.on && P.queue === q && l.length) { P.queue.push(...l); if (P.order !== P.queue) P.order.push(...l); this.busy = false; P.say(); return true; } } catch (e) { console.warn('wave', e); } finally { this.busy = false; } return false;
  },
  async set(x) { Object.assign(this.s, x); this.ready = null; await this.save(); if (this.on) { P.queue.length = P.i + 1; P.order = [...P.queue]; this.feed(true); } this.card(); if (!this.on) this.warm(); },
  tell(t, v) { const k = Who.id(t.artist || ''); if (!k) return; this.s.w[k] = Math.max(-3, Math.min(2.5, (this.s.w[k] || 0) + v)); this.save(); },

  /* ── карточка ── */
  html() { const chips = (o, k, name) => `<div class="chips" role="group" aria-label="${name}">${Object.entries(o).map(([x, n]) => `<button data-do="waveSet" data-f="${k}" data-k="${x}" aria-pressed="${this.s[k] === x}">${n}</button>`).join('')}</div>`; return `<section class="hsec wave"><div class="wv"><canvas aria-hidden="true"></canvas><h2>Волна</h2><p id="wvT"></p><button class="wvp" data-do="wave"></button></div>${chips(this.moods, 'mood', 'Настроение')}${chips(this.mixes, 'mix', 'Что играть')}</section>`; },
  card() {
    const b = $('.wvp'); if (!b) return; const go = this.on && P.want, t = P.cur; b.innerHTML = this.busy && !this.on ? '<span class="spin" role="status"></span>' : ic(go ? 'pause' : 'play', 'f'); b.setAttribute('aria-label', go ? 'Пауза' : 'Включить волну');
    $('#wvT').textContent = this.on && t ? `${t.artist ? t.artist + ', ' : ''}«${t.title}»` : navigator.onLine ? Who.chosen().length ? 'Бесконечная музыка из твоих артистов и похожих на них' : 'Бесконечная музыка. Выбери артистов, и она станет твоей' : 'Из песен, которые лежат на устройстве'; $$('[data-do=waveSet]').forEach(x => x.setAttribute('aria-pressed', this.s[x.dataset.f] === x.dataset.k)); this.paint();
  },
  // Дорожки пластинки, развёрнутые в линии. У каждого настроения своя высота, частота и скорость.
  form: { any: [9, 1.5, .5, 2], up: [15, 2.6, 1.1, 5], calm: [6, .9, .22, 1], sad: [12, .7, .2, 1.6], party: [13, 3.4, 1.3, 7], night: [8, 1.2, .32, 3] }, now: null, t: 0,
  paint() { if (this.raf) return; this.last = performance.now(); const step = n => { const cv = $('.wv canvas'); if (!cv || document.hidden) { this.raf = 0; return; } const dt = Math.min(50, n - this.last) / 1000, to = this.form[this.s.mood], calm = Disc.calm?.matches; this.last = n; this.now ||= [...to]; let d = 0; this.now = this.now.map((v, i) => { d += Math.abs(to[i] - v); return calm ? to[i] : v + (to[i] - v) * Math.min(1, dt * 4); }); const live = this.on && P.want; if (live && !calm) this.t += dt * this.now[2]; this.lines(cv); this.raf = live && !calm || d > .02 && !calm ? requestAnimationFrame(step) : 0; }; this.raf = requestAnimationFrame(step); },
  lines(cv) {
    const r = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } const g = cv.getContext('2d'), c = getComputedStyle(cv), [A, F, , K] = this.now, N = 15, T = this.t; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); g.lineWidth = 1.6; g.lineJoin = 'round';
    for (let i = 0; i < N; i++) { const y = H * .6 + i * H * .42 / (N - 1), k = Math.sin((i + 1) / N * Math.PI) * .75 + .25; g.strokeStyle = i % 5 === 2 ? c.accentColor : c.color; g.globalAlpha = i % 5 === 2 ? 1 : .2 + .45 * i / N; g.beginPath(); for (let x = -4; x <= W + 4; x += 4) { const u = x / 360; g[x < 0 ? 'moveTo' : 'lineTo'](x, y + k * (A * 1.3 * Math.sin(u * F * 4 + T * 2 + i * .16) + A * .5 * Math.sin(u * F * 9.3 - T * 3.1 + i * .4) + K * .35 * Math.sin(u * 47 + T * 6 + i))); } g.stroke(); } g.globalAlpha = 1;
  },
};
