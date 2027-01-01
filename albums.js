'use strict';
// Альбомы из каталога iTunes (запасной каталог Deezer) и собранные для тебя миксы.

// Песня из каталога как обычный трек: её можно лайкать и класть в плейлист, а играть она будет с YouTube или отрывком
const song = o => ({ id: `song:${Who.id(o.artist)}|${Who.id(o.title)}`, kind: 'song', title: o.title, artist: o.artist || '', album: o.album || '', duration: o.duration || 0, url: o.url || '', art: o.art || '', page: o.page || '', canSave: false });
const big = (u, n = 300) => https(u).replace(/\/\d+x\d+bb/, `/${n}x${n}bb`);

const Alb = {
  sets: new Map(), bare: s => String(s).replace(/\s+-\s+(Single|EP)$/i, ''),
  tunes: (path, o) => getScript(`https://itunes.apple.com/${path}?` + Q(o), 9000).then(d => d.results || []),
  one(x, cc) { const n = x.trackCount || 0, t = x.collectionName || ''; return { src: 'albums', id: String(x.collectionId), cc, title: this.bare(t), artist: x.artistName, year: (x.releaseDate || '').slice(0, 4), date: x.releaseDate || '', n, kind: / - Single$/i.test(t) || n < 4 ? 'single' : / - EP$/i.test(t) ? 'ep' : 'album', art: big(x.artworkUrl100, 600), page: https(x.collectionViewUrl) }; },
  tidy(l) { const s = new Set(); return l.filter(a => { const k = Who.id(a.artist) + '|' + Who.id(a.title) + a.kind; return a.title && !s.has(k) && s.add(k); }).sort((a, b) => b.date.localeCompare(a.date)); },

  // Все альбомы и синглы артиста, новые сверху. Помним неделю.
  async list(a) {
    const key = 'alb:' + a.k, old = await DB.get('kv', key).catch(() => null); if (old && Date.now() - old.at < 7 * 864e5) return old.l; let l = [];
    for (const country of ['DE', 'RU', 'US']) { try { l = (await this.tunes('search', { term: a.name, media: 'music', entity: 'album', attribute: 'artistTerm', limit: 100, country })).filter(x => Who.near(a.name, x.artistName) > .8).map(x => this.one(x, country)); } catch (e) { console.warn('itunes albums', country, e); } if (l.length > 1) break; }
    if (!l.length) try { await Who.info(a); if (a.dz) l = (await Who.dz(`artist/${a.dz}/albums`, { limit: 100 })).map(x => ({ src: 'albums', dz: x.id, id: 'dz' + x.id, title: x.title, artist: a.name, year: (x.release_date || '').slice(0, 4), date: x.release_date || '', n: 0, kind: x.record_type === 'ep' ? 'ep' : x.record_type === 'single' ? 'single' : 'album', art: https(x.cover_big || x.cover_medium), page: https(x.link) })); } catch (e) { console.warn('deezer albums', e); }
    l = this.tidy(l); if (l.length) await DB.put('kv', { l, at: Date.now() }, key).catch(() => {}); else if (old) return old.l; return l;
  },
  async open(al) {
    let l; if (al.dz) l = (await Who.dz(`album/${al.dz}/tracks`, { limit: 200 })).map(x => song({ title: x.title, artist: x.artist?.name || al.artist, album: al.title, duration: x.duration, url: https(x.preview), art: al.art, page: https(x.link) }));
    else l = (await this.tunes('lookup', { id: al.id, entity: 'song', limit: 200, country: al.cc || 'DE' })).filter(x => x.wrapperType === 'track' && x.kind === 'song').sort((a, b) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber).map(x => song({ title: x.trackName, artist: x.artistName, album: al.title, duration: Math.round(x.trackTimeMillis / 1000) || 0, url: https(x.previewUrl), art: big(x.artworkUrl100), page: https(x.trackViewUrl) }));
    const s = new Set(); l = l.filter(t => !s.has(t.id) && s.add(t.id)).map(t => Lib.note(t)); const set = { title: al.title, artist: al.artist, tracks: l }; for (const t of l) this.sets.set(t.id, set); return l;
  },
  // Свежие альбомы выбранных артистов: не больше восьми артистов за раз, iTunes разрешает мало запросов в минуту
  async fresh() { const c = Who.chosen().slice(-8), l = (await Promise.all(c.map(a => this.list(a).catch(() => [])))).map(x => x.filter(y => y.kind !== 'single').slice(0, 3)).flat(); return this.tidy(l).slice(0, 18); },
  async preview(t) { for (const country of ['DE', 'RU', 'US']) { const x = (await this.tunes('search', { term: `${t.artist} ${t.title}`, media: 'music', entity: 'song', limit: 5, country }).catch(() => [])).find(x => Who.near(t.artist, x.artistName) > .74 && Who.near(t.title, x.trackName) > .8 && x.previewUrl); if (x) { t.url = https(x.previewUrl); t.art ||= big(x.artworkUrl100); return true; } } return false; },
  card: (a, i, act = 'album') => `<button class="card" data-do="${act}" data-n="${i}">${cover(a.art, a.title)}<b>${esc(a.title)}</b><small>${esc(act === 'albNew' || UI.view === 'find' ? a.artist : [a.year, a.kind === 'ep' ? 'EP' : ''].filter(Boolean).join(', '))}</small></button>`,
};

Sources.albums = {
  name: 'Альбомы', about: 'Альбомы целиком, песня за песней. Пока строка пустая, показываю новое у твоих артистов. Каталог iTunes.', hint: 'Артист или альбом', chips: ['скриптонит', 'miyagi', 'кино группа крови', 'linkin park', 'the weeknd'],
  async search(q) { if (!q) return { albums: await Alb.fresh() }; const r = []; for (const country of ['DE', 'RU']) { r.push(...(await Alb.tunes('search', { term: q, media: 'music', entity: 'album', limit: 50, country })).map(x => Alb.one(x, country))); if (r.length > 5) break; } const s = new Set(); return { albums: r.filter(a => !s.has(a.id) && s.add(a.id)).sort((a, b) => (a.kind === 'single') - (b.kind === 'single')) }; },
  open: a => Alb.open(a),
};

// Миксы: каждый день новые альбомы из выбранных артистов и похожих на них. Список делаем сразу, песни собираем, когда откроешь.
const Mixes = {
  v: null, day: () => new Date().toLocaleDateString('sv'),
  hash: s => [...String(s)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261),
  rnd(s) { let a = this.hash(s); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
  pick(l, n, r) { return l.map(x => [r(), x]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); },
  names: l => l.slice(0, 3).join(', ') + (l.length > 3 ? ` и ещё ${l.length - 3}` : ''),
  async plan(again) {
    const c = Who.chosen(), key = c.map(a => a.k).sort().join(), day = this.day(); this.v ||= await DB.get('kv', 'mixes').catch(() => null); if (!again && this.v?.day === day && this.v.key === key) return this.v.l;
    const salt = again ? (this.v?.salt || 0) + 1 : 0, r = this.rnd(day + salt), l = [], add = (id, title, who, sub, x = {}) => l.push({ id, title, who: who.map(a => a.name), sub, seed: day + salt + id, ...x });
    if (c.length > 1) { const w = this.pick(c, 7, r); add('day', 'Микс дня', w, this.names(w.map(a => a.name))); }
    for (const a of this.pick(c, c.length > 3 ? 2 : 1, r)) add('like:' + a.k, a.name + ' и компания', [a], `${a.name} и похожие артисты`, { sim: 5 });
    const g = Object.entries(Who.groups).map(([n, s]) => [n, c.filter(a => s.split('|').some(x => Who.id(x.split('=')[0]) === a.k))]).filter(x => x[1].length > 1 && x[1].length < c.length); for (const [n, w] of this.pick(g, 2, r)) add('g:' + n, n, this.pick(w, 7, r), this.names(w.map(a => a.name)));
    if (c.length) add('new', 'Новые для тебя', [], 'Похожие на твоих, но ещё не выбранные', { fresh: 6 });
    if (this.loved().length > 7) add('fav', 'На повторе', [], 'То, что ты включаешь чаще всего', { fav: 1 });
    add('bg', 'Для фона', [], 'Играет и с погашенным экраном', { bg: 1 });
    this.v = { day, key, salt, l }; await this.save(); return l;
  },
  save() { return DB.put('kv', this.v, 'mixes').catch(() => {}); },
  loved() { const n = Plays.d?.t || {}; return [...Lib.tracks.values()].filter(t => !['artist', 'ext', 'radio', 'podcast', 'hit'].includes(t.kind) && (t.liked || n[t.id])).sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0) || (b.added || 0) - (a.added || 0)); },
  async songs(a) { if (Who.songsOf.has(a.k)) return Who.songsOf.get(a.k); if (Yt.has) { const l = await Yt.lite(a).catch(() => null); if (l?.length) return l; } return Who.songs(a); },   // один поиск на артиста, а не три
  // Песни микса: поровну от каждого, один артист не идёт два раза подряд, песни из соседних миксов не повторяются
  async make(m, again) {
    if (m.tracks && !again) return m.tracks.map(t => Lib.note(t)); if (again) m.seed += '+'; const r = this.rnd(m.seed); let l = [];
    if (m.fav) l = this.pick(this.loved().slice(0, 40), 20, r); else if (m.bg) l = await Bg.fill(r); else {
      let w = m.who.map(name => Who.card({ name })); if (m.sim) w = [...w, ...this.pick((await Who.like(w[0]).catch(() => [])).slice(0, 12), m.sim, r)]; if (m.fresh) w = this.pick((await Who.maybe().catch(() => [])).slice(0, 14), m.fresh, r);
      const used = new Set(this.v.l.filter(x => x !== m).flatMap(x => x.tracks || []).map(t => t.id)), each = Math.max(3, Math.ceil(20 / (w.length || 1))), got = await Promise.all(w.map(a => this.songs(a).catch(() => []))), per = got.map((s, i) => { const top = s.slice(0, 18), n = m.sim && !i ? each + 2 : each, free = top.filter(t => !used.has(t.id)); return this.pick(free.length >= n ? free : top, n, r); });
      for (let i = 0; per.some(s => s[i]); i++) l.push(...this.pick(per.map(s => s[i]).filter(Boolean), 99, r)); for (let i = 1; i < l.length; i++) if (l[i].artist === l[i - 1].artist) { const j = l.findIndex((t, n) => n > i && t.artist !== l[i].artist); if (j > 0) [l[i], l[j]] = [l[j], l[i]]; }
      const s = new Set(); l = l.filter(t => !s.has(t.id) && s.add(t.id)).slice(0, 22); m.cast = w.map(a => a.name);
    }
    if (l.length) { m.tracks = l.map(({ id, kind, title, artist, album, duration, url, art, page, canSave, yat }) => ({ id, kind, title, artist, album, duration, url, art, page, canSave, yat })); await this.save(); } return l;
  },

  // Обложка рисуется из названия и дня: пластинка, дуги, уровни звука или закат из дорожек
  pals: [['#1f3bd6', '#ffe3e8', '#ff93a8'], ['#ff93a8', '#2a0d1c', '#1f3bd6'], ['#5b1834', '#ffd9df', '#ff6f5e'], ['#0f7d8c', '#f3fbe9', '#ffd23f'], ['#f08a3c', '#1d1030', '#ffe9cf'], ['#7c2a86', '#ffe9fb', '#ffb52e'], ['#0d3b2e', '#dff5d8', '#ff93a8'], ['#c91f3c', '#fff0e6', '#ffb7a0']],
  face(m) {
    const h = this.hash(m.seed), r = this.rnd(m.seed + 'c'), n = this.v?.l.indexOf(m) ?? 0, [a, b, c] = this.pals[(this.hash(this.v?.day + this.v?.salt) + n) % 8], k = (this.hash(this.v?.day) % 4 + n) % 4, f = x => x.toFixed(1); let s = '';
    if (k === 0) { const x = 64 + r() * 14, y = 74 + r() * 8; s = `<circle cx="${f(x)}" cy="${f(y)}" r="44" fill="${c}"/>` + [40, 36, 32, 28, 24, 20].map(q => `<circle cx="${f(x)}" cy="${f(y)}" r="${q}" fill="none" stroke="${a}" stroke-width=".7"/>`).join('') + `<circle cx="${f(x)}" cy="${f(y)}" r="15" fill="${b}"/><path d="M${f(x - 15)} ${f(y)}a15 15 0 0 0 30 0z" fill="${a}"/><circle cx="${f(x)}" cy="${f(y)}" r="1.6" fill="${c}"/>`; }
    if (k === 1) for (let y = m.title.length > 18 ? 1 : 0; y < 3; y++) for (let x = 0; x < 5; x++) { const q = Math.floor(r() * 4), X = x * 20, Y = 40 + y * 20; s += `<path transform="rotate(${q * 90} ${X + 10} ${Y + 10})" d="M${X} ${Y}h20a20 20 0 0 1-20 20z" fill="${r() < .68 ? c : b}"/>`; }
    if (k === 2) for (let i = 0; i < 10; i++) { const q = 10 + Math.abs(Math.sin(i * .7 + h % 7)) * 34 + r() * 12; s += `<rect x="${i * 10 + 1}" y="${f(100 - q)}" width="8" height="${f(q + 6)}" rx="4" fill="${i === h % 10 ? b : c}"/>`; }
    if (k === 3) s = [58, 48, 38, 28, 18, 8].map((q, i) => `<circle cx="${30 + h % 40}" cy="102" r="${q}" fill="${[c, a, b][i % 3]}"/>`).join('');
    const t = m.title, w = Math.max(...t.split(' ').map(x => x.length)), z = Math.min(t.length < 11 ? 17 : t.length < 20 ? 13.5 : 11, 118 / w); return `<span class="mixc" style="--c1:${a};--c2:${b};--fs:${f(z)}cqw"><svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg><b>${esc(t)}</b></span>`;
  },
  shelf(l) { return `<div class="shelf mixes">${l.map((m, i) => `<button class="card" data-do="mix" data-n="${i}">${this.face(m)}<small>${esc(m.sub)}</small></button>`).join('')}</div>`; },
};
