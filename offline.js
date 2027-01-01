'use strict';
// Без интернета: что уже на устройстве, запас музыки, которую авторы разрешили скачивать, и свои файлы вместо песен с YouTube.
const Off = {
  links: {}, auto: true, stale: true, map: null, job: null,
  async init() { this.links = await DB.get('kv', 'links').catch(() => null) || {}; this.auto = await DB.get('kv', 'off-auto').catch(() => null) ?? true; },
  songs: () => [...Lib.tracks.values()].filter(t => t.saved && t.kind !== 'podcast'),
  name: s => Who.id(Ext.plain(s)) || Who.id(s),
  index() { if (this.stale || !this.map) { this.map = new Map(); this.stale = false; for (const t of Lib.tracks.values()) if (t.saved && t.kind === 'file') { const k = this.name(t.title); this.map.has(k) ? this.map.get(k).push(t) : this.map.set(k, [t]); } } return this.map; },
  // Свой файл этой же песни: привязанный руками или найденный по артисту и названию
  file(t) {
    if (!t || t.saved) return t || null; if (!['yt', 'song', 'hit'].includes(t.kind)) return null; const f = Lib.tracks.get(this.links[t.id]); if (f?.saved) return f; const m = this.index(); if (!m.size) return null;
    const l = m.get(this.name(t.title)) || m.get(this.name(String(t.title).split(/\s[-–—]\s/).pop())); if (!l) return null; const a = Who.id(t.artist || '');
    return l.find(f => f.artist ? Who.id(f.artist) === a || Who.near(f.artist, t.artist) > .85 || Who.near(t.artist, f.artist) > .85 : t.duration && Math.abs(f.duration - t.duration) < 4) || null;
  },
  can(t) { return !!this.file(t); },
  // Лайки и песни из плейлистов, которым для офлайна не хватает файла
  lack() { const ids = new Set(Lib.lists.flatMap(p => p.items)); return [...Lib.tracks.values()].filter(t => ['yt', 'song'].includes(t.kind) && (t.liked || t.inLib || ids.has(t.id)) && !this.file(t)).sort((a, b) => (b.liked ? 1 : 0) - (a.liked ? 1 : 0) || (b.added || 0) - (a.added || 0)); },
  async link(t, f) { const r = await Lib.addFiles([f]), x = Lib.tracks.get(`f:${f.name}:${f.size}`); if (!x?.saved) return toast(r.full ? 'На устройстве кончилось место' : 'Этот файл не похож на музыку'); this.links[t.id] = x.id; await DB.put('kv', this.links, 'links'); toast(`«${t.title}» теперь играет без интернета`); UI.sync(); UI.refresh(); },

  // Запас: свободная музыка под жанры твоих артистов
  async find(n) {
    const G = Bg.genres(), W = { 'Hip-Hop/Rap': 'hip hop', Pop: 'pop', Rock: 'rock', Alternative: 'indie', Electronic: 'electronic', Trap: 'trap' }, top = G.length ? G.slice(0, 3) : ['Electronic', 'Hip-Hop/Rap'], ok = t => t.canSave && !Lib.get(t.id)?.saved && (!t.duration || t.duration > 60 && t.duration < 720), sh = (l, k = 999) => Mixes.pick(l, k, Math.random), get = p => p.catch(e => { console.warn('stash', e); return []; });
    const au = get(Promise.all(top.flatMap(g => [Sources.audius.top(g), Sources.audius.top(g, 'allTime')].map(get))).then(l => sh(l.flat().filter(ok)))), ja = get(Promise.all(top.map(g => Sources.jamendo.search(W[g]).then(r => r.tracks || []))).then(l => sh(l.flat().filter(ok))));
    const ia = get((async () => { const al = (await Promise.all(top.map(g => get(Sources.archive.search(W[g], true).then(r => r.albums))))).flatMap(l => sh(l, Math.ceil(n / 5))); return (await Promise.all(sh(al, 14).map(a => get(Sources.archive.open(a).then(l => sh(l.filter(ok), 4)))))).flat(); })());
    const L = (await Promise.all([au, ja, ia])), out = [], s = new Set(); for (let i = 0; L.some(l => l[i]); i++) for (const l of L) if (l[i] && !s.has(l[i].id) && s.add(l[i].id)) out.push(Lib.note(l[i])); return out;
  },
  async fill(n) {
    if (this.job) return; const j = this.job = { n, done: 0, stop: false, name: '' }; this.draw(); navigator.storage?.persist?.().catch(() => {}); let bad = 0, full = false;
    try {
      for (const t of await this.find(n)) {
        if (j.stop || j.done >= n || bad > 12) break; j.name = t.title; this.draw(); const keep = t.inLib;
        try { await Lib.download(t); if (!keep) { t.inLib = false; t.stash = true; await DB.put('tracks', t); } j.done++; } catch (e) { bad++; console.warn('stash', t.title, e); if (/quota/i.test(e?.name + e?.message)) { full = true; break; } }
      }
    } finally { this.job = null; } toast(full ? `Место кончилось, скачано: ${j.done}` : j.done ? `Скачано песен: ${j.done}. Они играют без интернета` : 'Скачать не получилось. Проверь интернет и попробуй ещё раз'); this.draw(); UI.sync();
  },
  stash: () => [...Lib.tracks.values()].filter(t => t.stash && !t.inLib && t.saved),
  async drop() { for (const t of this.stash()) { if (P.cur === t) P.pause(); delete t.stash; await Lib.remove(t); } this.draw(); },
  draw() { if (UI.view === 'page' && UI.page?.type === 'off' || UI.view === 'hits') UI.refresh(); },
  long(l) { const n = Math.round(l.reduce((a, t) => a + (t.duration || 180), 0) / 60); return n > 59 ? `${Math.floor(n / 60)} ч ${n % 60} мин` : n + ' мин'; },
  sum() { const l = this.songs(); return l.length ? `${plural(l.length, 'песня', 'песни', 'песен')}, ${this.long(l)}` : ''; },

  page() {
    const l = this.songs().sort((a, b) => (a.stash ? 1 : 0) - (b.stash ? 1 : 0) || (b.added || 0) - (a.added || 0)), need = this.lack(), st = this.stash(), j = this.job, n = this.n ||= 30, home = !IOS || navigator.standalone || matchMedia('(display-mode:standalone)').matches; UI.tracks = l;
    return back + head('Без интернета') + (l.length ? `<p class="note">На устройстве ${this.sum()}. Играет без сети и с погашенным экраном.</p>${UI.bar(l)}` : '<p class="note">На устройстве пока нет песен. Добавь свои файлы или скачай запас.</p>') + (home ? '' : '<p class="note"><b>Поставь RIMMA на экран «Домой».</b> Из вкладки Safari телефон может стереть музыку, если не заходить неделю.</p>') +
      `<section class="set"><h3>Запас музыки</h3><p>Скачаю песни, которые авторы разрешили скачивать, в жанрах твоих артистов. Это Audius и Internet Archive: независимые музыканты, известных хитов там почти нет.</p>${j ? `<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${j.n}" aria-valuenow="${j.done}"><i style="width:${j.done / j.n * 100}%"></i></div><p>${j.name ? `${j.done} из ${j.n}. Качаю «${esc(j.name)}»` : 'Подбираю песни'}</p><div class="row"><button class="btn alt" data-do="offStop">Остановить</button></div>` : navigator.onLine ? `<div class="chips" role="group" aria-label="Сколько песен">${[15, 30, 60].map(x => `<button data-do="offN" data-k="${x}" aria-pressed="${x === n}">${x} песен</button>`).join('')}</div><div class="row"><button class="btn" data-do="offFill">${ic('save', 'sm')}Скачать, примерно ${n * 8} МБ</button>${st.length ? `<button class="btn alt" data-do="offDrop">Удалить запас: ${st.length}</button>` : ''}</div>` : '<p class="mute">Скачивать можно, когда есть интернет.</p>'}</section>` +
      `<section class="set"><h3>Твои песни</h3><p>${need.length ? `${plural(need.length, 'песня играет', 'песни играют', 'песен играют')} только с YouTube: скачивать оттуда нельзя. ` : ''}Добавь свои файлы, и RIMMA сама найдёт пары к лайкнутым песням. Они заиграют без интернета, в фоне и с эквалайзером.</p><div class="row"><button class="btn" data-do="files">${ic('plus', 'sm')}Добавить файлы</button></div><div class="line"><span><b>Скачивать лайкнутое сразу</b><br><span class="mute">Если автор разрешил скачивание</span></span><button class="sw" role="switch" data-do="offAuto" aria-checked="${this.auto}" aria-label="Скачивать лайкнутое сразу"></button></div>${need.length ? `<div class="list lack">${need.slice(0, UI.page.all ? 300 : 6).map(t => `<div class="tr" data-id="${esc(t.id)}">${art(t)}<span class="tx"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></span><button class="btn alt" data-do="offFile" data-k="${esc(t.id)}">Файл</button><button class="ib" data-do="offBuy" data-k="${esc(t.id)}" aria-label="Где взять файл: ${esc(t.title)}">${ic('find')}</button></div>`).join('')}</div>${need.length > 6 && !UI.page.all ? `<button class="btn alt" data-do="offAll">Показать все: ${need.length}</button>` : ''}` : ''}</section>` + (l.length ? `<section class="set"><h3>На устройстве</h3>${list(l, 'v', UI.max)}</section>` : '');
  },
};
