'use strict';
// Открытые источники. Каждый возвращает либо треки, либо альбомы и подкасты, которые открываются отдельной страницей.

const https = u => String(u || '').replace(/^http:/, 'https:');
const Q = o => new URLSearchParams(o).toString();

async function getJSON(url, ms = 12000, referrerPolicy = 'no-referrer') {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal, referrerPolicy }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, body: await r.json().catch(() => null) }); return await r.json(); }
  finally { clearTimeout(t); }
}
// Запасной путь для серверов, которые не разрешают обычный запрос с чужой страницы, но официально поддерживают callback
function getScript(url, ms = 12000) {
  return new Promise((ok, no) => {
    const n = 'cb' + Math.random().toString(36).slice(2), s = document.createElement('script');
    const end = f => { clearTimeout(t); s.remove(); setTimeout(() => delete window[n], 1000); f(); }, t = setTimeout(() => end(() => no(new Error('timeout'))), ms);
    window[n] = d => end(() => ok(d)); s.onerror = () => end(() => no(new Error('script'))); s.src = `${url}&callback=${n}`; document.head.append(s);
  });
}
const either = url => getJSON(url).catch(() => getScript(url));
async function firstOf(list, fn) { let e; for (const x of list) try { return await fn(x); } catch (err) { e = err; } throw e; }

const Sources = {
  clips: {
    get name() { return Yt.clips ? 'Клипы' : 'Песни'; }, hint: 'Артист и песня', get chips() { return Yt.clips ? ['новинки 2027', 'русский рэп клип', 'поп клип', 'рок клип', 'официальный клип'] : ['новинки 2027', 'русский рэп', 'русский поп', 'русский рок', 'инди', 'фонк']; },
    get about() { return Yt.clips ? 'Клипы целиком и бесплатно с YouTube или Rutube. Играют в плеере сервиса, пока экран включён.' : 'Песни целиком с YouTube: сначала аудиоверсии с обложкой. Их можно лайкать и добавлять в плейлисты. Играют, пока открыта RIMMA.'; },
    async search(q) { if (Yt.clips) return { tracks: await Ext.search(q || 'официальный клип премьера 2027') }; if (!Yt.has) return { needYt: true }; return { tracks: await Yt.find(q || 'русские хиты 2027') }; },
  },
  who: {
    name: 'Артисты', about: 'Найди исполнителя по имени или нику, можно с ошибкой или русскими буквами. Внутри: его песни и похожие артисты.', hint: 'Имя или ник', chips: ['мияги', 'макан', 'кино', 'weeknd', 'линкин парк', 'бтс'],
    async search(q) { return { who: q ? await Who.find(q) : [...Who.chosen(), ...(await Who.maybe())] }; },
  },
  audius: {
    name: 'Audius', about: 'Треки независимых артистов целиком, без регистрации. Пока строка пустая, показываю популярное за неделю.', hint: 'Артист, трек или жанр',
    chips: ['Electronic', 'Hip-Hop/Rap', 'House', 'Techno', 'Ambient', 'Lo-Fi', 'Rock', 'Drum & Bass'],
    hosts: ['https://api.audius.co', 'https://discoveryprovider.audius.co'],
    async search(q) {
      const d = await firstOf(this.hosts, async h => ({ h, r: await getJSON(`${h}/v1/tracks/${q ? 'search' : 'trending'}?${Q(q ? { query: q, limit: 40, app_name: 'RIMMA' } : { time: 'week', limit: 40, app_name: 'RIMMA' })}`) }));
      return { tracks: this.map(d) };
    },
    async top(genre, time = 'month') { return this.map(await firstOf(this.hosts, async h => ({ h, r: await getJSON(`${h}/v1/tracks/trending?${Q({ genre, time, limit: 40, app_name: 'RIMMA' })}`) }))); },
    map(d) {
      return (d.r.data || []).filter(t => t.is_streamable !== false && !t.is_delete).map(t => ({
        id: 'au:' + t.id, kind: 'audius', title: t.title, artist: t.user?.name || '', album: '', duration: t.duration || 0,
        url: `${d.h}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=RIMMA`, art: https(t.artwork?.['480x480'] || t.artwork?.['150x150']),
        page: t.permalink ? 'https://audius.co' + t.permalink : '', canSave: !!(t.is_downloadable ?? t.downloadable) && !t.is_download_gated && !t.is_stream_gated, mood: t.mood || '',
      }));
    },
  },
  archive: {
    name: 'Архив', about: 'Internet Archive: нетлейблы, альбомы под Creative Commons и концертные записи групп, которые разрешили их выкладывать.', hint: 'Группа, жанр, альбом',
    chips: ['ambient', 'jazz', 'electronic', 'post-rock', 'techno', 'folk', 'chiptune', 'dub'],
    async search(q, calm) {   // calm: только нетлейблы, без многочасовых концертов
      const w = q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim(), free = calm ? 'collection:netlabels' : '(licenseurl:(*creativecommons.org*) OR collection:(netlabels OR etree))';
      const u = 'https://archive.org/advancedsearch.php?' + Q({ q: `${w ? `(${w}) AND ` : 'collection:netlabels AND '}mediatype:(audio OR etree) AND ${free}`, rows: 40, page: 1, output: 'json', 'sort[]': 'downloads desc' }) + ['identifier', 'title', 'creator', 'licenseurl', 'year'].map(f => '&fl[]=' + f).join('');
      const d = await either(u), one = x => Array.isArray(x) ? x[0] : x;
      return { albums: (d.response?.docs || []).map(a => ({ src: 'archive', id: a.identifier, title: one(a.title) || a.identifier, artist: one(a.creator) || '', year: one(a.year), lic: https(one(a.licenseurl)), art: 'https://archive.org/services/img/' + encodeURIComponent(a.identifier) })) };
    },
    async open(a) {
      const d = await either(`https://archive.org/metadata/${encodeURIComponent(a.id)}?x=1`), best = new Map(), rank = ['VBR MP3', '320Kbps MP3', '256Kbps MP3', '192Kbps MP3', '128Kbps MP3', 'MP3', '64Kbps MP3'];
      for (const f of d.files || []) {
        const r = rank.indexOf(f.format); if (r < 0) continue;
        const k = f.original || f.name.replace(/(_vbr|_64kb)?\.mp3$/i, ''), h = best.get(k); if (!h || r < h.r) best.set(k, { f, r });
      }
      const sec = s => String(s || 0).split(':').reduce((a, x) => a * 60 + +x, 0) || 0, base = `https://archive.org/download/${encodeURIComponent(a.id)}/`;
      const files = [...best.values()].map(x => x.f).sort((x, y) => (parseInt(x.track) || 999) - (parseInt(y.track) || 999) || x.name.localeCompare(y.name, undefined, { numeric: true }));
      return files.map(f => ({ id: `ia:${a.id}/${f.name}`, kind: 'archive', title: f.title || Tags.fromName(f.name.split('/').pop()).title, artist: f.artist || f.creator || a.artist, album: a.title, duration: sec(f.length), url: base + f.name.split('/').map(encodeURIComponent).join('/'), art: a.art, page: 'https://archive.org/details/' + encodeURIComponent(a.id), lic: a.lic, canSave: true }));
    },
  },
  radio: {
    name: 'Радио', about: 'Живые станции со всего мира из каталога Radio Browser. Пока строка пустая, показываю станции на русском.', hint: 'Название станции или жанр',
    chips: ['rock', 'pop', 'русский рок', 'jazz', 'lofi', 'dance', 'hip-hop', 'classical', 'metal', 'news'],
    hosts: ['https://de1.api.radio-browser.info', 'https://fi1.api.radio-browser.info', 'https://all.api.radio-browser.info'],
    async search(q) {
      const base = { limit: 40, hidebroken: true, is_https: true, order: 'clickcount', reverse: true }, hls = !!document.createElement('audio').canPlayType('application/vnd.apple.mpegurl');
      const d = await firstOf(this.hosts, h => Promise.all((q ? [{ name: q }, { tag: q.toLowerCase() }] : [{ language: 'russian' }]).map(x => getJSON(`${h}/json/stations/search?${Q({ ...base, ...x })}`, 9000))).then(r => r.flat()));
      return { tracks: this.pick(d, hls) };
    },
    pick(d, hls) {
      const ids = new Set(), names = new Set();
      return d.filter(s => /^https:/.test(s.url_resolved || s.url) && (hls || !+s.hls) && !ids.has(s.stationuuid) && ids.add(s.stationuuid) && !names.has(s.url_resolved) && names.add(s.url_resolved)).map(s => ({
        id: 'ra:' + s.stationuuid, kind: 'radio', title: s.name.trim(), artist: [s.country, (s.tags || '').split(',').filter(Boolean).slice(0, 2).join(', '), s.bitrate ? s.bitrate + ' кбит/с' : ''].filter(Boolean).join(', '),
        album: '', duration: 0, url: s.url_resolved || s.url, art: https(s.favicon), page: /^https?:/.test(s.homepage) ? s.homepage : '', canSave: false }));
    },
  },
  podcast: {
    name: 'Подкасты', about: 'Каталог Apple Podcasts. Выпуск можно скачать и слушать без интернета, место остановки запоминается.', hint: 'Название подкаста или тема',
    chips: ['история', 'наука', 'технологии', 'музыка', 'комедия', 'кино', 'бизнес', 'english'],
    async search(q) {
      try {
        const d = await getScript('https://itunes.apple.com/search?' + Q({ media: 'podcast', entity: 'podcast', term: q || 'музыка', country: 'RU', limit: 30 }), 8000);
        return { albums: d.results.map(p => ({ src: 'podcast', id: String(p.collectionId), title: p.collectionName, artist: p.artistName, art: https(p.artworkUrl600 || p.artworkUrl100) })) };
      } catch {   // на части iPhone Apple уводит такой запрос в своё приложение, тогда берём открытый каталог fyyd
        const d = await getJSON('https://api.fyyd.de/0.2/search/podcast?' + Q({ title: q || 'music', count: 30 }));
        return { albums: d.data.map(p => ({ src: 'podcast', id: 'fy' + p.id, title: p.title, artist: p.author || '', art: https(p.smallImageURL || p.imgURL) })) };
      }
    },
    async open(a) {
      if (a.id.startsWith('fy')) {
        const d = await getJSON(`https://api.fyyd.de/0.2/podcast/episodes?podcast_id=${a.id.slice(2)}&count=60`);
        return (d.data.episodes || []).filter(e => e.enclosure).map(e => this.ep(a, 'fy' + e.id, e.title, e.enclosure, e.duration, e.pubdate));
      }
      const d = await getScript('https://itunes.apple.com/lookup?' + Q({ id: a.id, media: 'podcast', entity: 'podcastEpisode', country: 'RU', limit: 100 }));
      return d.results.filter(e => e.episodeUrl).map(e => this.ep(a, String(e.trackId), e.trackName, e.episodeUrl, e.trackTimeMillis / 1000, e.releaseDate));
    },
    ep: (a, id, title, url, dur, date) => ({ id: 'po:' + id, kind: 'podcast', title, artist: a.title, album: date ? new Date(String(date).replace(' ', 'T')).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) : '', duration: +dur || 0, url: https(url), art: a.art, canSave: true }),
  },
  jamendo: {
    name: 'Jamendo', about: 'Большой каталог музыки под Creative Commons. Нужен бесплатный ключ.', hint: 'Артист, трек или жанр', chips: ['rock', 'chillout', 'electronic', 'hiphop', 'metal', 'classical'],
    async search(q) {
      const key = await DB.get('kv', 'jamendo'); if (!key) return { needKey: true };
      const d = await getJSON('https://api.jamendo.com/v3.0/tracks/?' + Q({ client_id: key, format: 'json', limit: 40, audioformat: 'mp32', order: q ? 'relevance' : 'popularity_week', ...(q && { search: q }) }));
      if (d.headers?.status !== 'success') throw new Error(d.headers?.error_message || 'Ключ не подошёл');
      return { tracks: d.results.map(t => ({ id: 'ja:' + t.id, kind: 'jamendo', title: t.name, artist: t.artist_name, album: t.album_name, duration: +t.duration || 0, url: t.audio, saveUrl: t.audiodownload, art: https(t.image), page: t.shareurl, lic: https(t.license_ccurl), canSave: !!t.audiodownload_allowed })) };
    },
  },
};
// Хиты. Чарт iTunes отдаёт названия и 30-секундные отрывки: по условиям Apple их можно только проигрывать, рядом нужны ссылка на магазин и пометка «предоставлено iTunes».
const Hits = {
  lands: { ru: 'Россия', de: 'Германия', us: 'США', gb: 'Британия', kz: 'Казахстан', tr: 'Турция', fr: 'Франция', kr: 'Корея' },
  async chart(cc) {
    const d = await getJSON(`https://itunes.apple.com/${cc}/rss/topsongs/limit=50/json`), at = (x, k) => x?.attributes?.[k];
    const list = [].concat(d.feed?.entry || []).map(e => {
      const L = [].concat(e.link || []), clip = L.find(l => at(l, 'rel') === 'enclosure' || /^audio/.test(at(l, 'type') || '')), shop = L.find(l => at(l, 'rel') === 'alternate'), im = [].concat(e['im:image'] || []).pop()?.label;
      return { id: 'hit:' + at(e.id, 'im:id'), kind: 'hit', title: e['im:name']?.label || '', artist: e['im:artist']?.label || '', album: '', duration: 30, url: https(at(clip, 'href')), art: https(im).replace(/\/\d+x\d+bb/, '/300x300bb'), page: https(at(shop, 'href')), canSave: false };
    }).filter(t => t.title && !t.id.endsWith('undefined'));
    return { at: Date.now(), made: Date.parse(d.feed?.updated?.label) || 0, list };
  },
  // Сравниваем с чартом не моложе 18 часов, чтобы стрелки показывали движение за день, а не за минуту
  async load(cc) {
    const old = await DB.get('kv', 'hits:' + cc).catch(() => null), now = await this.chart(cc), ranks = l => Object.fromEntries(l.map((t, i) => [t.id, i + 1]));
    now.base = old ? !old.base || Date.now() - old.base.at > 42 * 36e5 && Date.now() - old.at > 18 * 36e5 ? { at: old.at, r: ranks(old.list) } : old.base : null;
    if (now.list.length) await DB.put('kv', now, 'hits:' + cc).catch(() => {}); return now;
  },
  async radio() {
    const base = { limit: 15, hidebroken: true, is_https: true, order: 'clickcount', reverse: true }, hls = !!document.createElement('audio').canPlayType('application/vnd.apple.mpegurl');
    const d = await firstOf(Sources.radio.hosts, h => Promise.all([{ language: 'russian', tag: 'hits' }, { language: 'russian', tag: 'pop' }, { language: 'russian', countrycode: 'DE' }, { countrycode: 'RU', tag: 'top' }].map(x => getJSON(`${h}/json/stations/search?${Q({ ...base, ...x })}`, 9000))).then(r => r.flat()));
    return Sources.radio.pick(d, hls).slice(0, 24);
  },
};
const KIND = { yt: 'YouTube', song: 'Песня', artist: 'Исполнитель', ext: 'Плеер сервиса', hit: 'Отрывок 30 секунд, предоставлен iTunes', file: 'Мой файл', audius: 'Audius', archive: 'Internet Archive', radio: 'Радио', podcast: 'Подкаст', jamendo: 'Jamendo', link: 'По ссылке', demo: 'Демо' };

// Три коротких демо-трека синтезируются прямо в браузере, чтобы было что послушать до загрузки своих файлов
async function makeDemos() {
  const rate = 22050, hz = n => 440 * 2 ** ((n - 69) / 12);
  const make = async (len, fn) => {
    const c = new OfflineAudioContext(1, rate * len, rate), out = c.createGain(); out.gain.value = .55; out.connect(c.destination);
    const note = (t, d, n, type, g, cut = 2400) => { const o = c.createOscillator(), e = c.createGain(), f = c.createBiquadFilter(); o.type = type; o.frequency.value = hz(n); f.type = 'lowpass'; f.frequency.value = cut; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + Math.min(.02, d / 4) + (d > 2 ? .6 : 0)); e.gain.setTargetAtTime(0, t + d * .6, d * .18); o.connect(f).connect(e).connect(out); o.start(t); o.stop(t + d + .4); };
    const nb = c.createBuffer(1, rate * .2, rate), x = nb.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    const hat = (t, g, hp = 6000, d = .03) => { const s = c.createBufferSource(), e = c.createGain(), f = c.createBiquadFilter(); s.buffer = nb; f.type = 'highpass'; f.frequency.value = hp; e.gain.setValueAtTime(g, t); e.gain.setTargetAtTime(0, t, d); s.connect(f).connect(e).connect(out); s.start(t); };
    const kick = (t, g = .8) => { const o = c.createOscillator(), e = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); e.gain.setValueAtTime(g, t); e.gain.setTargetAtTime(0, t + .05, .08); o.connect(e).connect(out); o.start(t); o.stop(t + .5); };
    fn({ note, hat, kick, len }); const b = (await c.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + b.length * 2)), s = (p, t) => [...t].forEach((ch, i) => v.setUint8(p + i, ch.charCodeAt(0)));
    s(0, 'RIFF'); v.setUint32(4, 36 + b.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, b.length * 2, true);
    b.forEach((y, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, y)) * 32000, true)); return new Blob([v.buffer], { type: 'audio/wav' });
  };
  const defs = [
    ['Ночной трамвай', 48, ({ note, hat, kick, len }) => { const B = .5, ch = [[57, 60, 64, 67], [53, 57, 60, 64], [60, 64, 67, 71], [55, 59, 62, 65]]; for (let b = 0; b * B < len - 2; b++) { const t = b * B, c = ch[(b >> 3) % 4]; if (b % 8 === 0) c.forEach(n => note(t, 4, n, 'triangle', .1, 1200)); if (b % 2 === 0) note(t, .8, c[0] - 24, 'sine', .4); if (b % 4 === 0) kick(t); if (b % 4 === 2) hat(t, .25, 1800, .05); hat(t + .25, .09); note(t + (b % 3 ? 0 : .25), .5, c[(b * 3) % 4] + 12, 'sine', .13); } }],
    ['Тёплый шум', 40, ({ note, hat, len }) => { [[50, 57, 62, 66], [47, 54, 62, 66], [43, 55, 59, 66], [45, 57, 61, 64]].forEach((c, i) => { for (const t of [i * 5, i * 5 + 20]) if (t < len - 4) { c.forEach((n, k) => note(t + k * .3, 5, n, k % 2 ? 'sawtooth' : 'triangle', k % 2 ? .05 : .15, 700)); note(t + 2.5, 2, c[3] + 12, 'sine', .07); } }); for (let t = 0; t < len; t += .37) hat(t + Math.random() * .3, .03, 4000, .01); }],
    ['Четыре этажа', 44, ({ note, hat, kick, len }) => { const B = 60 / 124, r = [45, 45, 48, 43]; for (let b = 0; b * B < len - 1; b++) { const t = b * B, k = r[(b >> 2) % 4]; kick(t, .85); hat(t + B / 2, .2); if (b % 2) hat(t, .22, 1500, .04); [0, .25, .5, .75].forEach((s, i) => i && note(t + s * B, .16, k - 12 + (i === 2 ? 12 : 0), 'sawtooth', .22, 500 + 60 * (b % 16))); if (b >= 16 && b % 4 === 0) [12, 15, 19, 22].forEach((n, i) => note(t + i * B * .75, .3, k + n + 12, 'square', .07, 1800)); } }],
  ];
  const res = [];
  for (const [title, len, fn] of defs) {
    const t = { id: 'demo:' + title, kind: 'demo', title, artist: 'RIMMA', album: 'Демо', duration: len, saved: true, inLib: true };
    await DB.put('blobs', await make(len, fn), t.id); await Lib.keep(t); res.push(Lib.get(t.id));
  }
  return res;
}
