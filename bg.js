'use strict';
// Музыка с погашенным экраном. YouTube в этот момент замолкает: играть в фоне он разрешает только своему приложению.
// Поэтому RIMMA включает то, что в фоне играть может (свои файлы, Audius, радио), а когда вернёшься, предлагает продолжить песню.
const Bg = {
  phone: matchMedia('(hover:none) and (pointer:coarse)').matches, mode: 'mine', back: null, list: null, src: '', names: { mine: 'Моя музыка', open: 'Audius', radio: 'Радио', off: 'Ничего' },
  can: t => !['yt', 'song', 'hit', 'ext', 'artist'].includes(t.kind),
  async init() {
    const m = await DB.get('kv', 'bg').catch(() => ''); if (this.names[m]) this.mode = m;
    document.addEventListener('visibilitychange', () => document.hidden ? this.leave() : this.come()); $('#bgGo').onclick = () => this.resume(); $('#bgX').onclick = () => this.drop();
  },
  async set(m) { this.mode = m; this.list = null; this.src = ''; await DB.put('kv', m, 'bg').catch(() => {}); if (P.el === P.yt) this.arm(); },
  mix: l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; },
  own() { const k = Who.id(P.cur?.artist || ''), l = this.mix([...Lib.tracks.values()].filter(t => t.saved && t.kind !== 'podcast')); return [...l.filter(t => Who.id(t.artist || '') === k), ...l.filter(t => Who.id(t.artist || '') !== k)]; },
  // Открытая музыка в жанрах выбранных артистов
  async open() {
    const old = await DB.get('kv', 'bg-open').catch(() => null); if (old && Date.now() - old.at < 864e5) return old.l.map(t => Lib.note(t)); const G = { 'Русский рэп': 'Hip-Hop/Rap', 'Хип-хоп': 'Hip-Hop/Rap', 'Русский поп': 'Pop', 'Поп': 'Pop', 'K-pop': 'Pop', 'Русский рок': 'Rock', 'Рок и метал': 'Rock', 'Русское инди': 'Alternative', 'Инди': 'Alternative', 'Электроника': 'Electronic', 'Фонк': 'Trap' }, n = {};
    for (const a of Who.chosen()) for (const [g, s] of Object.entries(Who.groups)) if (s.split('|').some(x => Who.id(x.split('=')[0]) === a.k)) n[G[g]] = (n[G[g]] || 0) + 1;
    const top = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 2); let l = (await Promise.all(top.map(g => Sources.audius.top(g).catch(() => [])))).flat(); if (l.length < 8) l = [...l, ...(await Sources.audius.search('')).tracks]; l = l.slice(0, 60).map(t => Lib.note(t)); if (l.length) DB.put('kv', { l, at: Date.now() }, 'bg-open').catch(() => {}); return l;
  },
  async pool() {
    if (this.mode === 'off') return []; if (this.mode === 'mine') { const l = this.own(); if (l.length) return l; }
    if (this.mode === 'radio') { const l = [...Lib.tracks.values()].filter(t => t.kind === 'radio'); return l.length ? l : (await Hits.radio()).map(t => Lib.note(t)); }
    return this.mix(await this.open());
  },
  // Для микса «Для фона»: сначала свои файлы, потом открытая музыка
  async fill(r) { const own = Mixes.pick(this.own(), 12, r), l = await this.open().catch(() => []); return [...own, ...Mixes.pick(l, 24 - own.length, r)]; },
  // Пока играет YouTube, заранее готовим первую фоновую песню: после блокировки экрана на загрузку времени почти нет
  async arm() {
    if (!this.phone || this.mode === 'off' || this.job) return; const sig = this.mode === 'mine' && [...Lib.tracks.values()].some(t => t.saved && t.kind !== 'podcast') ? P.cur.id : this.mode + '-net'; if (this.src && this.sig === sig) return; this.job = true;   // свои файлы подбираем под каждую песню, сетевые один раз
    try { const l = await this.pool(), s = l.length ? await Lib.src(l[0]) : ''; if (s && P.el === P.yt) { this.list = l; this.src = s; this.sig = sig; P.plain.src = s; P.plain.preload = 'auto'; } } catch (e) { console.warn('bg', e); } finally { this.job = false; }
  },
  leave() {
    const y = P.yt; if (!this.phone || P.el !== y || !this.src || !(P.want || performance.now() - (y.stop || -9e9) < 1500)) return;
    const was = { queue: P.queue, order: P.order, i: P.i, pos: P.time(), title: P.cur.title }; P.hand(this.list, this.src); this.back = was; this.list = null; this.src = '';
  },
  come() { $('#bgb').hidden = !this.back; if (this.back) $('#bgT').textContent = `«${this.back.title}» на паузе`; },
  resume() { const b = this.back; this.drop(); if (b) P.take(b); },
  drop() { this.back = null; $('#bgb').hidden = true; },
  // Экран погашен, а следующая в очереди песня с YouTube: берём ближайшую, которая умеет играть в фоне
  async skip(n) {
    if (!this.phone || !document.hidden || !P.queue[n] || this.can(P.queue[n])) return false; const j = P.queue.findIndex((t, i) => i > n && this.can(t)); if (j > 0) { P.i = j; P.start(); return true; }
    const was = { queue: P.queue, order: P.order, i: n, pos: 0, title: P.queue[n].title }, l = await this.pool().catch(() => []); if (!l.length) return false; P.playList(l); this.back = was; return true;
  },
};
