'use strict';
// Хранилище: всё лежит в IndexedDB этого браузера. Если она недоступна, плеер работает, но забывает всё после закрытия.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PREVIEW = !!window.RIMMA_PREVIEW;                // пробная страница без доступа к интернет-каталогам
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fmt = s => {
  if (!isFinite(s) || s < 0) return '0:00';
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};

const DB = {
  db: null, mem: {},
  open() {
    return new Promise(done => {
      let r;
      try { r = indexedDB.open('tonarm', 1); }   // имя базы осталось от первой версии, чтобы музыка не потерялась
      catch { return done(false); }
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('tracks', { keyPath: 'id' });
        d.createObjectStore('playlists', { keyPath: 'id' });
        for (const n of ['blobs', 'arts', 'kv']) d.createObjectStore(n);
      };
      r.onsuccess = () => { this.db = r.result; done(true); };
      r.onerror = r.onblocked = () => done(false);
    });
  },
  run(store, mode, fn) {
    return new Promise((ok, no) => {
      const t = this.db.transaction(store, mode), q = fn(t.objectStore(store));
      t.oncomplete = () => ok(q?.result);
      t.onerror = t.onabort = () => no(t.error || new Error('Хранилище недоступно'));
    });
  },
  m(store) { return this.mem[store] ??= new Map(); },
  async get(store, key) { return this.db ? this.run(store, 'readonly', s => s.get(key)) : this.m(store).get(key); },
  async all(store) { return this.db ? this.run(store, 'readonly', s => s.getAll()) : [...this.m(store).values()]; },
  async keys(store) { return this.db ? this.run(store, 'readonly', s => s.getAllKeys()) : [...this.m(store).keys()]; },
  async put(store, val, key) {
    if (!this.db) return void this.m(store).set(key ?? val.id, val);
    return this.run(store, 'readwrite', s => key === undefined ? s.put(val) : s.put(val, key));
  },
  async del(store, key) { return this.db ? this.run(store, 'readwrite', s => s.delete(key)) : void this.m(store).delete(key); },
};

const Lib = {
  tracks: new Map(), lists: [], seen: new Map(), urls: new Map(), arts: new Map(), gone: { t: {}, l: {} },

  async load() {
    await DB.open();
    try {
      for (const t of await DB.all('tracks')) { if (t.kind === 'demo') t.artist = 'RIMMA'; this.tracks.set(t.id, t); }
      this.gone = await DB.get('kv', 'gone') || this.gone;
      this.lists = (await DB.all('playlists')).sort((a, b) => a.created - b.created);
    } catch (e) { console.warn(e); }
  },
  get(id) { return this.tracks.get(id) || this.seen.get(id); },
  // Запись о треке одна на весь плеер: повторный поиск не должен терять лайк или скачанный файл
  note(t) { const have = this.get(t.id); if (have) return have; this.seen.set(t.id, t); return t; },
  async keep(t) {
    Off.stale = true;
    if (!this.tracks.has(t.id)) { t.added = Date.now(); this.tracks.set(t.id, t); delete this.gone.t[t.id]; }
    await DB.put('tracks', t); Sync.changed();
  },
  // lt, et, pt: когда менялись лайк, название и место в подкасте. По ним синхронизация решает, чья правка новее.
  async like(t) { t.liked = !t.liked; t.lt = Date.now(); if (t.liked) { t.inLib = true; delete t.stash; } await this.keep(t); if (Wave.on && P.cur === t) Wave.tell(t, t.liked ? .7 : -.7); if (t.liked && Off.auto && t.canSave && t.url && !t.saved && navigator.onLine) this.download(t).then(() => UI.refresh(), e => console.warn('auto save', e)); return t.liked; },
  async putList(p) { p.mt = Date.now(); await DB.put('playlists', p); Sync.changed(); },
  async bury(kind, id, at = Date.now()) { this.gone[kind][id] = at; const old = Date.now() - 180 * 864e5; for (const m of Object.values(this.gone)) for (const k in m) if (m[k] < old) delete m[k]; await DB.put('kv', this.gone, 'gone'); Sync.changed(); },
  async remove(t, at) {
    if (t.kind !== 'demo') await this.bury('t', t.id, at);
    Off.stale = true; this.tracks.delete(t.id); Object.assign(t, { inLib: false, liked: false, saved: false });
    await DB.del('tracks', t.id); await DB.del('blobs', t.id); this.forget(t.id);
    for (const p of this.lists) if (p.items.includes(t.id)) { p.items = p.items.filter(x => x !== t.id); at ? await DB.put('playlists', p) : await this.putList(p); }
    if (t.artKey && ![...this.tracks.values()].some(x => x.artKey === t.artKey)) await DB.del('arts', t.artKey);
    if (t.kind !== 'file') this.seen.set(t.id, t);
  },
  forget(id) { const u = this.urls.get(id); if (u) { URL.revokeObjectURL(u); this.urls.delete(id); } },

  // Ссылка на звук: скачанный файл, если он есть, иначе адрес в сети. Держим не больше четырёх открытых файлов.
  async src(t) {
    const y = t.kind === 'yt' ? t : t.kind === 'song' ? Yt.got.get(t.id) : null; if (y) return 'yt:' + (y.vid || y.id.slice(3));
    if (!t.saved) return t.url || null;
    if (this.urls.has(t.id)) { const u = this.urls.get(t.id); this.urls.delete(t.id); this.urls.set(t.id, u); return u; }
    const b = await DB.get('blobs', t.id);
    if (!b) { t.saved = false; return t.url || null; }
    const u = URL.createObjectURL(b); this.urls.set(t.id, u);
    for (const old of this.urls.keys()) { if (this.urls.size <= 4) break; if (old !== P.cur?.id) this.forget(old); }
    return u;
  },
  async art(t) {
    if (!t) return '';
    if (t.artKey) {
      if (!this.arts.has(t.artKey)) { const b = await DB.get('arts', t.artKey).catch(() => null); this.arts.set(t.artKey, b ? URL.createObjectURL(b) : ''); }
      const u = this.arts.get(t.artKey); if (u) return u;
    }
    return /^https:/.test(t.art || '') ? t.art : '';
  },

  async addList(name) { const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, items: [], created: Date.now() }; this.lists.push(p); await this.putList(p); return p; },
  async toList(p, tracks) {
    let n = 0;
    for (const t of tracks) if (!p.items.includes(t.id)) { await this.keep(t); p.items.push(t.id); n++; }
    if (n) await this.putList(p); return n;
  },
  async delList(p, at) { this.lists = this.lists.filter(x => x !== p); await DB.del('playlists', p.id); await this.bury('l', p.id, at); },

  async addFiles(files, onStep) {
    const res = { added: 0, same: 0, bad: 0, full: false, first: null };
    navigator.storage?.persist?.().catch(() => {});
    const list = [...files].filter(f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|flac|ogg|oga|opus|wav)$/i.test(f.name));
    res.bad = files.length - list.length;
    for (const [i, f] of list.entries()) {
      onStep?.(i + 1, list.length);
      const id = `f:${f.name}:${f.size}`, have = this.tracks.get(id);
      if (have?.saved) { res.same++; continue; }
      try {
        const tag = await Tags.read(f).catch(() => ({})), guess = Tags.fromName(f.name);
        const t = have || { id, kind: 'file', file: f.name };
        t.title ||= tag.title || guess.title; t.artist ||= tag.artist || guess.artist; t.album ||= tag.album || '';
        // Копируем содержимое: ссылка на исходный файл ломается, если его переместить или удалить
        const blob = new Blob([await f.arrayBuffer()], { type: f.type || Tags.mime(f.name) });
        await DB.put('blobs', blob, id);
        t.duration ||= await Tags.duration(blob);
        if (tag.pic && !t.artKey) {
          t.artKey = tag.album ? `a:${t.artist}|${tag.album}` : id;
          if (!await DB.get('arts', t.artKey)) await DB.put('arts', await Tags.shrink(tag.pic), t.artKey);
        }
        t.saved = true; t.inLib = true; await this.keep(t);
        res.added++; res.first ||= t;
      } catch (e) {
        console.warn(f.name, e);
        if (/quota/i.test(e?.name + e?.message)) { res.full = true; await DB.del('blobs', id).catch(() => {}); break; }
        res.bad++;
      }
    }
    return res;
  },

  async download(t, onPct) {
    const r = await fetch(t.saveUrl || t.url, { referrerPolicy: 'no-referrer' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const total = +r.headers.get('content-length') || 0, parts = []; let got = 0;
    for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) onPct?.(got / total); }
    const type = r.headers.get('content-type') || 'audio/mpeg';
    if (/text|html|json/.test(type) || got < 1000) throw new Error('Вместо звука пришло что-то другое');
    await DB.put('blobs', new Blob(parts, { type }), t.id);
    if (t.art && !t.artKey) try { const a = await fetch(t.art); if (a.ok) { await DB.put('arts', await Tags.shrink(await a.blob()), t.id); t.artKey = t.id; } } catch { /* обложка останется сетевой */ }
    t.saved = true; t.inLib = true; await this.keep(t);
  },
  async undownload(t) { Off.stale = true; t.saved = false; if (t.kind === 'file') t.off = true;   // off: не копировать обратно само
    await DB.del('blobs', t.id); this.forget(t.id); await DB.put('tracks', t); },

  // Снимок медиатеки: его сохраняет экспорт и им обмениваются связанные устройства
  state() {
    const tracks = [...this.tracks.values()].filter(t => t.kind !== 'demo' && (!t.stash || t.inLib)).map(({ stash, saved, artKey, noFx, off, alts, vid, hit, views, audio, yat, clip, ...t }) => ({ ...t, has: !!saved, ak: artKey }));
    return { app: 'rimma', v: 2, tracks, playlists: this.lists.map(p => ({ ...p, items: p.items.filter(i => !i.startsWith('demo:')) })), gone: this.gone, look: Look.v };
  },
  export() { return JSON.stringify(this.state(), null, 1); },
  async import(text) { await this.merge(JSON.parse(text)); },
  // Слияние с чужим снимком. Ничего не теряем: лайк, название и плейлист берём из более поздней правки, удалённое удаляем, остальное складываем.
  async merge(d) {
    if (!['rimma', 'tonarm'].includes(d?.app) || !Array.isArray(d.tracks) || !Array.isArray(d.playlists)) throw new Error('Это не файл RIMMA');
    const str = (x, n = 500) => typeof x === 'string' ? x.slice(0, n) : '', url = x => /^(https?:)/.test(x || '') ? String(x) : undefined, num = x => +x || 0, puts = [], mine = this.gone; let n = 0;
    const gone = k => Object.entries(d.gone?.[k] || {}).filter(([, at]) => num(at));
    for (const x of d.tracks) {
      if (typeof x?.id !== 'string' || (mine.t[x.id] || 0) > Math.max(num(x.added), num(x.lt))) continue;
      const t = this.tracks.get(x.id);
      if (!t) {
        const old = this.seen.get(x.id) || {}, z = Object.assign(old, { id: x.id, kind: str(x.kind, 20), title: str(x.title) || 'Без названия', artist: str(x.artist), album: str(x.album), duration: num(x.duration), url: url(x.url), saveUrl: url(x.saveUrl), art: url(x.art), page: url(x.page), lic: url(x.lic), file: str(x.file), canSave: !!x.canSave, liked: !!x.liked, inLib: !!x.inLib, added: num(x.added) || Date.now(), lt: num(x.lt), et: num(x.et), pt: num(x.pt), pos: num(x.pos), saved: false });
        this.tracks.set(z.id, z); puts.push(z); n++; continue;
      }
      let c = false; const set = (k, v) => { if (t[k] !== v) { t[k] = v; c = true; } };
      if (num(x.lt) > num(t.lt)) { set('liked', !!x.liked); set('lt', num(x.lt)); } else if (!num(x.lt) && !num(t.lt) && x.liked) set('liked', true);
      if (num(x.et) > num(t.et)) { set('title', str(x.title)); set('artist', str(x.artist)); set('album', str(x.album)); set('et', num(x.et)); }
      if (num(x.pt) > num(t.pt)) { set('pos', num(x.pos)); set('pt', num(x.pt)); }
      if (x.inLib && !t.inLib) set('inLib', true); if (c) { puts.push(t); n++; }
    }
    for (const t of puts) await DB.put('tracks', t);
    for (const [id, at] of gone('t')) { const t = this.tracks.get(id); if (t && at > Math.max(num(t.added), num(t.lt))) { await this.remove(t, at); n++; } else if (!t && !mine.t[id]) mine.t[id] = at; }
    for (const p of d.playlists) {
      if (typeof p?.id !== 'string' || !Array.isArray(p.items) || (mine.l[p.id] || 0) > num(p.mt)) continue;
      const items = p.items.filter(i => this.tracks.has(i)), have = this.lists.find(l => l.id === p.id), name = str(p.name, 200) || 'Плейлист';
      if (!have) { const z = { id: p.id, name, items, created: num(p.created) || Date.now(), mt: num(p.mt) }; this.lists.push(z); await DB.put('playlists', z); n++; }
      else if (num(p.mt) > num(have.mt) || !num(p.mt) && !num(have.mt)) {
        const own = have.items.filter(i => i.startsWith('demo:')), next = num(p.mt) ? [...items, ...own] : [...new Set([...have.items, ...items])];
        if (next.join() !== have.items.join() || have.name !== name) n++; Object.assign(have, { name, items: next, mt: num(p.mt) }); await DB.put('playlists', have);
      }
    }
    for (const [id, at] of gone('l')) { const p = this.lists.find(x => x.id === id); if (p && at > num(p.mt)) { await this.delList(p, at); n++; } else if (!p && !mine.l[id]) mine.l[id] = at; }
    if (await Look.merge(d.look)) n++;
    this.lists.sort((a, b) => a.created - b.created); await DB.put('kv', mine, 'gone').catch(() => {}); return n;
  },
};

// Теги из файлов: ID3 (mp3), Vorbis (flac), iTunes-атомы (m4a)
const Tags = {
  mime: n => ({ mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav' }[n.split('.').pop().toLowerCase()] || 'audio/mpeg'),
  fromName(n) {
    const s = n.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\s*\d{1,3}[.)\s-]+(?=\S)/, '').trim() || n, m = s.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: '', title: s };
  },
  // В старых русских mp3 под видом latin1 часто лежит cp1251
  legacy(b) {
    let hi = 0, cyr = 0, abc = 0;
    for (const c of b) { if (c >= 0x80) { hi++; if (c >= 0xc0 || c === 0xa8 || c === 0xb8) cyr++; } else if ((c | 32) >= 97 && (c | 32) <= 122) abc++; }
    return new TextDecoder(hi && cyr / hi > .8 && cyr >= abc ? 'windows-1251' : 'windows-1252').decode(b);
  },
  clean: s => s.replace(/\0+$/, '').split('\0')[0].trim(),
  async read(f) {
    const h = new Uint8Array(await f.slice(0, 12).arrayBuffer()), s = String.fromCharCode(...h);
    if (s.startsWith('ID3')) return this.id3(new Uint8Array(await f.slice(0, 10 + this.syn(h, 6)).arrayBuffer()));
    if (s.startsWith('fLaC')) return this.flac(f);
    if (s.slice(4, 8) === 'ftyp') return this.mp4(f);
    const e = new Uint8Array(await f.slice(-128).arrayBuffer());
    if (String.fromCharCode(...e.slice(0, 3)) === 'TAG') { const g = (a, b) => this.clean(this.legacy(e.slice(a, b))); return { title: g(3, 33), artist: g(33, 63), album: g(63, 93) }; }
    return {};
  },
  syn: (b, i) => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3],
  u32: (b, i) => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0,
  id3(b) {
    const ver = b[3], out = {};
    if ((b[5] & 0x80) && ver < 4) { const r = []; for (let i = 10; i < b.length; i++) { r.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0) i++; } const n = new Uint8Array(10 + r.length); n.set(b.slice(0, 10)); n.set(r, 10); b = n; }
    let p = 10; if (b[5] & 0x40) p += ver === 4 ? this.syn(b, 10) : 4 + this.u32(b, 10);
    const text = d => this.clean(d[0] === 1 ? new TextDecoder(d[1] === 0xfe ? 'utf-16be' : 'utf-16le').decode(d.slice(d[1] >= 0xfe ? 3 : 1)) : d[0] === 2 ? new TextDecoder('utf-16be').decode(d.slice(1)) : d[0] === 3 ? new TextDecoder().decode(d.slice(1)) : this.legacy(d.slice(1)));
    const names = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album' }, L = ver === 2 ? 6 : 10;
    while (p + L < b.length && b[p]) {
      const id = String.fromCharCode(...b.slice(p, p + (ver === 2 ? 3 : 4)));
      const n = ver === 2 ? b[p + 3] << 16 | b[p + 4] << 8 | b[p + 5] : ver === 4 ? this.syn(b, p + 4) : this.u32(b, p + 4);
      if (!n || p + L + n > b.length) break;
      const d = b.slice(p + L, p + L + n); p += L + n;
      if (names[id]) out[names[id]] ||= text(d);
      else if ((id === 'APIC' || id === 'PIC') && !out.pic) {
        let i = 1, mime = 'image/jpeg';
        if (ver === 2) { if (String.fromCharCode(...d.slice(1, 4)) === 'PNG') mime = 'image/png'; i = 4; }
        else { const z = d.indexOf(0, 1); mime = String.fromCharCode(...d.slice(1, z)) || mime; i = z + 1; }
        i++; // тип картинки
        if (d[0] === 1 || d[0] === 2) { while (i < d.length && (d[i] || d[i + 1])) i += 2; i += 2; } else i = d.indexOf(0, i) + 1;
        if (d.length - i > 100) out.pic = new Blob([d.slice(i)], { type: mime.includes('/') ? mime : 'image/jpeg' });
      }
    }
    return out;
  },
  async flac(f) {
    const out = {}; let p = 4;
    for (let last = false; !last && p < f.size;) {
      const h = new Uint8Array(await f.slice(p, p + 4).arrayBuffer()), type = h[0] & 127, n = h[1] << 16 | h[2] << 8 | h[3]; last = !!(h[0] & 128); p += 4;
      if (type === 4) {
        const b = new Uint8Array(await f.slice(p, p + n).arrayBuffer()), v = new DataView(b.buffer), T = new TextDecoder(); let i = 4 + v.getUint32(0, true), c = v.getUint32(i, true); i += 4;
        while (c-- && i + 4 <= n) { const l = v.getUint32(i, true), s = T.decode(b.slice(i + 4, i + 4 + l)), e = s.indexOf('='), k = s.slice(0, e).toLowerCase(); i += 4 + l; if (['title', 'artist', 'album'].includes(k)) out[k] ||= s.slice(e + 1).trim(); }
      } else if (type === 6 && !out.pic) {
        const b = new Uint8Array(await f.slice(p, p + n).arrayBuffer()), ml = this.u32(b, 4), mime = String.fromCharCode(...b.slice(8, 8 + ml)), dl = this.u32(b, 8 + ml), at = 8 + ml + 4 + dl + 16, len = this.u32(b, at);
        out.pic = new Blob([b.slice(at + 4, at + 4 + len)], { type: mime });
      }
      p += n;
    }
    return out;
  },
  async mp4(f) {
    let p = 0, moov = null;
    while (p + 8 <= f.size) {
      const h = new Uint8Array(await f.slice(p, p + 16).arrayBuffer()); let n = this.u32(h, 0);
      if (n === 1) n = this.u32(h, 8) * 2 ** 32 + this.u32(h, 12); if (n < 8) break;
      if (String.fromCharCode(...h.slice(4, 8)) === 'moov') { moov = new Uint8Array(await f.slice(p + 8, p + n).arrayBuffer()); break; }
      p += n;
    }
    const out = {}; if (!moov) return out;
    const kids = (b, skip = 0) => { const r = {}; for (let i = skip; i + 8 <= b.length;) { const n = this.u32(b, i); if (n < 8) break; r[String.fromCharCode(...b.slice(i + 4, i + 8))] ??= b.subarray(i + 8, i + n); i += n; } return r; };
    const udta = kids(moov).udta, meta = udta && kids(udta).meta, ilst = meta && kids(meta, 4).ilst; if (!ilst) return out;
    const a = kids(ilst), data = x => x && kids(x).data?.slice(8), T = new TextDecoder();
    for (const [k, n] of [['\xa9nam', 'title'], ['\xa9ART', 'artist'], ['\xa9alb', 'album']]) { const d = data(a[k]); if (d) out[n] = T.decode(d).trim(); }
    const c = data(a.covr); if (c?.length > 100) out.pic = new Blob([c], { type: c[0] === 0x89 ? 'image/png' : 'image/jpeg' });
    return out;
  },
  duration(blob) {
    return new Promise(ok => {
      const a = new Audio(), u = URL.createObjectURL(blob), end = v => { clearTimeout(t); URL.revokeObjectURL(u); a.removeAttribute('src'); ok(isFinite(v) ? v : 0); }, t = setTimeout(() => end(0), 4000);
      a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(0); a.src = u;
    });
  },
  async shrink(b) {
    try {
      const im = await createImageBitmap(b), k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      return await new Promise(r => c.toBlob(x => r(x || b), 'image/jpeg', .85));
    } catch { return b; }
  },
};
