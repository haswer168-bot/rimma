'use strict';
// Перенос из Spotify: читаем архив «Download your data» (zip или json) либо таблицу CSV. Всё разбирается прямо на устройстве.
const Spot = {
  need: /(^|\/)(YourLibrary|Playlist\d*|StreamingHistory_music_\d+|StreamingHistory\d+|Streaming_History_Audio_[^/]*)\.json$/i,
  async unzip(f) {
    const b = new Uint8Array(await f.arrayBuffer()), v = new DataView(b.buffer), out = []; let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('это не zip');
    let p = v.getUint32(e + 16, true); for (let i = v.getUint16(e + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
      const way = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); if (!this.need.test(name)) continue;
      const d = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = b.subarray(d, d + size); out.push({ name, text: way === 8 ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw) });
    } return out;
  },
  csv(s) { const r = [[]]; let c = '', q = false; for (let i = 0; i < s.length; i++) { const x = s[i]; if (q) { if (x === '"') { if (s[i + 1] === '"') { c += x; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ',') { r.at(-1).push(c); c = ''; } else if (x === '\n') { r.at(-1).push(c.replace(/\r$/, '')); c = ''; r.push([]); } else c += x; } if (c || r.at(-1).length) r.at(-1).push(c); return r.filter(x => x.length > 1); },
  async read(files) {
    const all = []; for (const f of files) { if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) all.push(...await this.unzip(f)); else all.push({ name: f.name, text: await f.text() }); }
    const d = { like: [], lists: [], who: [] }, ms = new Map(), hear = (a, n) => a && n > 0 && ms.set(a, (ms.get(a) || 0) + n);
    for (const { name, text } of all) {
      if (/\.csv$/i.test(name)) { const [h, ...rows] = this.csv(text.replace(/^\ufeff/, '')), at = re => h.findIndex(x => re.test(x.trim())), t = at(/^(track name|title|название)/i), a = at(/^(artist name|artists?|исполнитель)/i), al = at(/^(album name|album|альбом)/i); if (t < 0 || a < 0) continue; const items = rows.filter(r => r[t] && r[a]).map(r => song({ title: r[t], artist: r[a].split(/[;,]\s*/)[0], album: al < 0 ? '' : r[al] || '' })), n = name.replace(/\.csv$/i, '').replace(/_/g, ' ').trim(); if (/^liked( songs)?$|любим/i.test(n)) d.like.push(...items); else d.lists.push({ name: n, items }); continue; }
      let j; try { j = JSON.parse(text); } catch { continue; }
      if (Array.isArray(j)) { for (const x of j) hear(x.artistName || x.master_metadata_album_artist_name, x.msPlayed ?? x.ms_played); continue; }
      for (const x of j.tracks || []) if (x.track && x.artist) d.like.push(song({ title: x.track, artist: x.artist, album: x.album })); for (const x of j.artists || []) if (x.name) hear(x.name, 36e5);
      for (const p of j.playlists || []) { const items = (p.items || []).map(x => x.track).filter(x => x?.trackName && x.artistName).map(x => song({ title: x.trackName, artist: x.artistName, album: x.albumName })); if (items.length) d.lists.push({ name: p.name || 'Плейлист', items }); }
    }
    const s = new Set(); d.like = d.like.filter(t => !s.has(t.id) && s.add(t.id)); d.who = [...ms].sort((a, b) => b[1] - a[1]).slice(0, 15).map(x => x[0]); return d;
  },
  async open(files) {
    let d; try { toast('Читаю архив'); d = await this.read(files); } catch (e) { console.warn('spotify', e); return toast('Файл не читается. Нужен архив Spotify в формате zip'); } if (!d.like.length && !d.lists.length && !d.who.length) return toast('В файле нет музыки. Нужен архив «Account data» из Spotify');
    const it = (k, n, s) => n ? `<label class="tick"><input type="checkbox" name="${k}" checked><span><b>${s}</b></span></label>` : '', w = UI.sheet(`<form><h3>Нашёл в Spotify</h3>${it('like', d.like.length, `Любимые песни: ${d.like.length}`)}${it('lists', d.lists.length, `Плейлисты: ${d.lists.length}`)}${it('who', d.who.length, `Любимые артисты: ${d.who.length}`)}<p class="note">${d.who.length ? esc(Mixes.names(d.who)) + '. ' : ''}Переносятся названия, сами песни играют с YouTube.</p><div class="row"><button class="btn">Перенести</button><button type="button" class="btn alt" data-do="shut">Отмена</button></div></form>`);
    $('form', w).onsubmit = async e => { e.preventDefault(); const on = k => e.target.elements[k]?.checked; for (const k of ['like', 'lists', 'who']) if (!on(k)) d[k] = []; w.close(); await this.put(d); };
  },
  async put(d) {
    const now = Date.now(), use = (t, n) => { const have = Lib.tracks.get(t.id); if (have) return have; t = Lib.note(t); t.added = now - n; Lib.tracks.set(t.id, t); delete Lib.gone.t[t.id]; fresh.add(t); return t; }, fresh = new Set();
    d.like.forEach((x, n) => { const t = use(x, n); if (!t.liked) { t.liked = true; t.lt = now; fresh.add(t); } t.inLib = true; }); const lists = d.lists.map(p => [p.name, p.items.map((x, n) => use(x, n).id)]), l = [...fresh];
    for (let i = 0; i < l.length; i += 200) { await Promise.all(l.slice(i, i + 200).map(t => DB.put('tracks', t))); if (l.length > 400) toast(`Переношу: ${Math.min(i + 200, l.length)} из ${l.length}`); }
    for (const [name, ids] of lists) { const p = Lib.lists.find(x => x.name === name) || await Lib.addList(name); p.items = [...new Set([...p.items, ...ids])]; await Lib.putList(p); }
    let n = 0; for (const name of d.who) { const a = Who.card({ name }); if (!Who.has(a)) { await Who.toggle(a); n++; } } UI.mine = null; Sync.changed(); toast('Готово, всё в медиатеке и плейлистах'); if (d.like.length) UI.go('lib'); else if (d.lists.length) UI.go('lists'); else UI.go('hits');
  },
};
