'use strict';
// Песни с YouTube как обычные треки RIMMA: очередь, лайки, плейлисты, игла на пластинке.
// По правилам YouTube плеер остаётся на экране (не меньше 200×200) и в фоне не играет. Вместо клипов берём аудиоверсии с обложкой.

// Ведёт себя как <audio>, но внутри официальный плеер YouTube. Поэтому P управляет им так же, как файлами.
class YtEl extends EventTarget {
  constructor() {
    super(); Object.assign(this, { s: '', id: '', st: -1, c: 0, at: 0, d: 0, paused: true, ended: false, vol: 1, rate: 1, wait: [], ready: false, frame: null, error: null });
    addEventListener('message', e => this.got(e)); setInterval(() => { if (this.st === 1 && this.s) this.fire('timeupdate'); }, 250);
  }
  fire(n) { this.dispatchEvent(new Event(n)); }
  post(m) { this.frame?.contentWindow?.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...m }), 'https://www.youtube.com'); }
  cmd(func, ...args) { if (!this.frame) return; const m = { event: 'command', func, args }; this.ready ? this.post(m) : this.wait.push(m); }
  get src() { return this.s; }
  set src(v) { Object.assign(this, { s: v, id: v.slice(3), fresh: true, live: false, from: 0, c: 0, d: 0, st: -1, ended: false, paused: true, error: null }); }
  getAttribute() { return this.s || null; }
  removeAttribute() { const had = this.s; Object.assign(this, { s: '', fresh: false, paused: true, st: -1 }); clearTimeout(this.tap); if (had) this.cmd('stopVideo'); Yt.show(); }
  load() {}
  get duration() { return this.d || NaN; }
  get currentTime() { const t = this.c + (this.st === 1 ? (performance.now() - this.at) / 1000 * this.rate : 0); return this.d ? Math.min(t, this.d) : t; }
  set currentTime(t) { this.c = t; this.at = performance.now(); this.ended = false; if (this.fresh) this.from = t; else this.cmd('seekTo', t, true); this.fire('timeupdate'); }
  get volume() { return this.vol; } set volume(v) { this.vol = v; this.cmd('setVolume', Math.round(v * 100)); }
  get playbackRate() { return this.rate; } set playbackRate(r) { this.c = this.currentTime; this.at = performance.now(); this.rate = r; this.cmd('setPlaybackRate', r); }
  play() {
    this.paused = false;
    if (this.fresh) {
      this.fresh = false; const start = Math.floor(this.from || 0);
      if (this.frame) this.cmd('loadVideoById', { videoId: this.id, startSeconds: start });
      else {
        const f = this.frame = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = 'Плеер YouTube';
        f.src = `https://www.youtube.com/embed/${this.id}?autoplay=1&playsinline=1&enablejsapi=1&rel=0${start ? '&start=' + start : ''}${/^https?:$/.test(location.protocol) ? '&origin=' + encodeURIComponent(location.origin) : ''}`;
        f.onload = () => { let n = 0; const hi = () => { if (this.ready || n++ > 40) return; this.post({ event: 'listening' }); setTimeout(hi, 250); }; hi(); }; $('#ytWin').append(f);
      }
    } else this.cmd('playVideo');
    Yt.show(); clearTimeout(this.tap); this.tap = setTimeout(() => { if (!this.paused && this.st !== 1 && this.st !== 3) Yt.hint(true); }, 3500); return Promise.resolve();
  }
  pause() { this.paused = true; clearTimeout(this.tap); if (!this.fresh) this.cmd('pauseVideo'); }
  got(e) {
    if (!this.frame || e.source !== this.frame.contentWindow || e.origin !== 'https://www.youtube.com') return; let m; try { m = JSON.parse(e.data); } catch { return; }
    if (!this.ready) { this.ready = true; for (const x of ['onStateChange', 'onError']) this.cmd('addEventListener', x); for (const x of this.wait.splice(0)) this.post(x); this.cmd('setVolume', Math.round(this.vol * 100)); if (this.rate !== 1) this.cmd('setPlaybackRate', this.rate); }
    if (!this.s) return; if (m.event === 'onError') { this.error = { message: 'YouTube ' + m.info }; return this.fire('error'); }
    const i = m.event === 'onStateChange' ? { playerState: m.info } : m.info; if (!i || typeof i !== 'object' || i.videoData?.video_id && i.videoData.video_id !== this.id) return;   // запоздалые вести о прошлой песне
    if (i.duration > 0 && i.duration !== this.d) { const first = !this.d; this.d = i.duration; if (first) this.fire('loadedmetadata'); }
    if (typeof i.currentTime === 'number' && (this.live || i.currentTime < 3)) { this.c = i.currentTime; this.at = performance.now(); } if (typeof i.playerState === 'number' && i.playerState !== this.st) this.state(i.playerState);
  }
  state(s) {
    if (s === 0 && !this.live) return; this.c = this.currentTime; this.at = performance.now(); this.st = s;
    if (s === 1) { this.live = true; this.paused = this.ended = false; clearTimeout(this.tap); Yt.hint(false); this.fire('playing'); } else if (s === 2) { if (!this.paused) this.stop = performance.now(); this.paused = true; this.fire('pause'); } else if (s === 3) this.fire('waiting'); else if (s === 0) { this.ended = true; this.fire('ended'); }
  }
}

const Yt = {
  clips: false, has: false, day: 864e5,
  async init() { this.has = !!await DB.get('kv', 'youtube').catch(() => ''); this.clips = !!await DB.get('kv', 'clips-on').catch(() => false); const re = () => this.place(); addEventListener('resize', re); new ResizeObserver(re).observe($('#app')); this.ro = new ResizeObserver(re); for (const x of ['#slotDeck', '#slotDock']) this.ro.observe($(x)); $('#deck').addEventListener('transitionend', re); this.sweep().catch(() => {}); this.refresh().catch(() => {}); },
  get ok() { return this.has && !Ext.ytOff; },
  async setClips(v) { this.clips = v; await DB.put('kv', v, 'clips-on'); delete UI.find.res.clips; for (const t of Lib.seen.values()) delete t.clip; },

  /* ── данные ── */
  async api(path, o) {
    const key = await DB.get('kv', 'youtube').catch(() => ''); if (!key || Ext.ytOff) throw new Error('YouTube недоступен');
    try { return await getJSON(`https://www.googleapis.com/youtube/v3/${path}?` + Q({ ...o, key }), 9000, 'strict-origin-when-cross-origin'); }
    catch (e) { if ([400, 403, 429].includes(e.status)) { const s = JSON.stringify(e.body || ''); if (/quota|rateLimit/i.test(s) || e.status !== 400) Ext.ytOff = true; toast(/quota/i.test(s) ? 'Дневной лимит поиска YouTube кончился, обновится завтра' : 'YouTube не принял ключ, проверь его в настройках'); } throw e; }
  },
  txt: x => new DOMParser().parseFromString(String(x || ''), 'text/html').body.textContent,
  topic: /\s+[-–]\s+(Topic|Тема|Thema)$/i,
  // 3: аудиоверсия от YouTube Music, 2: «audio» или текст песни в названии, 0: обычное видео
  kind(title, channel) { return this.topic.test(channel) ? 3 : /\baudio\b|аудио|visuali[sz]er|lyric|текст песни/i.test(title) ? 2 : 0; },
  secs: s => { const m = String(s).match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/) || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); },
  async details(ids) {
    const out = []; for (let i = 0; i < ids.length; i += 50) { const d = await this.api('videos', { part: 'snippet,contentDetails,statistics,status', id: ids.slice(i, i + 50).join(), maxResults: 50 }); for (const v of d.items || []) if (v.status?.embeddable !== false) out.push({ id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, cid: v.snippet.channelId, artist: v.snippet.channelTitle.replace(this.topic, '').replace(/VEVO$/, ''), duration: this.secs(v.contentDetails?.duration), views: +v.statistics?.viewCount || 0, audio: this.kind(v.snippet.title, v.snippet.channelTitle) }); } return out;
  },
  async look(o) { const d = await this.api('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 25, ...o }), ids = (d.items || []).map(v => v.id?.videoId).filter(x => /^[\w-]{11}$/.test(x)); return { raw: d.items || [], list: ids.length ? await this.details([...new Set(ids)]) : [] }; },
  make(v, x = {}) { const t = Lib.note({ id: 'yt:' + v.id, kind: 'yt', title: x.title || v.title, artist: x.artist || v.artist, album: '', duration: v.duration, url: 'https://www.youtube.com/watch?v=' + v.id, page: 'https://www.youtube.com/watch?v=' + v.id, art: x.art || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, canSave: false, yat: Date.now() }); t.views = v.views || t.views; t.audio = v.audio; return t; },

  // Песня из чарта или каталога → её аудиоверсия. Находки помним 25 дней: правила YouTube разрешают хранить не дольше 30.
  got: new Map(), sid: t => Who.id(t.artist + ' ' + t.title), good(o) { return o && Date.now() - o.at < (o.id ? 25 : 3) * this.day; },
  tie(t, o) { const y = o.id ? this.make(o, { title: t.title, artist: t.artist, art: t.art }) : null; if (y) { y.alts ||= [...(o.alts || [])]; y.hit = t.id; } this.got.set(t.id, y); return y; },
  // Лучшие совпадения: аудиоверсия важнее, затем близость по длине
  match(t, list) { const far = v => t.kind === 'song' && t.duration > 45 ? Math.min(25, Math.abs(v.duration - t.duration)) : 0, good = []; for (let r = [...list].sort((a, b) => far(a) - a.audio * 7 - far(b) + b.audio * 7); good.length < 4;) { const b = Ext.best(t, r); if (!b) break; good.push(b); r = r.filter(x => x !== b); } return good; },
  learn(t, good) {
    const o = this.known[this.sid(t)] = good[0] ? { ...good[0], alts: good.slice(1).map(x => x.id), at: Date.now() } : { at: Date.now() }, ks = Object.keys(this.known); if (ks.length > 900) ks.sort((a, b) => this.known[a].at - this.known[b].at).slice(0, ks.length - 900).forEach(x => delete this.known[x]);
    clearTimeout(this.kt); this.kt = setTimeout(() => DB.put('kv', this.known, 'songs').catch(() => {}), 200); return this.tie(t, o);
  },
  async song(t) {
    if (t.kind === 'yt') return t; if (this.got.has(t.id)) return this.got.get(t.id); this.known ||= await DB.get('kv', 'songs').catch(() => null) || {}; const o = this.known[this.sid(t)]; if (this.good(o)) return this.tie(t, o); if (!this.ok) return null;
    const set = Alb.sets.get(t.id); if (set) { await (set.job ||= this.album(set).catch(e => console.warn('yt album', e))); if (this.got.has(t.id)) return this.got.get(t.id); if (!this.ok) return null; }
    const { list } = await this.look({ q: `${t.artist} ${t.title}`, videoCategoryId: 10, maxResults: 15 }); return this.learn(t, this.match(t, list));
  },
  // Альбом находим одним поиском по каналу артиста, а не отдельным на каждую песню. Сначала смотрим, что уже знаем из его топа.
  async album(set) {
    let left = set.tracks.filter(t => !this.got.has(t.id) && !this.good(this.known[this.sid(t)])); const take = l => { left = left.filter(t => { const g = this.match(t, l); if (g[0]) this.learn(t, g); return !g[0]; }); }, top = await DB.get('kv', 'yt:' + Who.id(set.artist)).catch(() => null);
    if (top) take(top.songs); if (!left.length) return; take((await this.look(top?.cid ? { channelId: top.cid, q: set.title, maxResults: 50 } : { q: `${set.artist} ${set.title}`, videoCategoryId: 10, maxResults: 50 })).list);
  },
  async find(q) { const { list } = await this.look({ q, videoCategoryId: 10 }), a = list.filter(v => v.audio && v.duration > 45); return (a.length > 2 ? a.sort((x, y) => y.audio - x.audio) : list.filter(v => v.duration > 45 && v.duration < 1200)).map(v => this.make(v)); },

  // Популярное у артиста: аудиоверсии с его канала «… - Topic», по числу прослушиваний. Плюс цифры его основного канала.
  near: (a, c) => Who.near(a.name, c.replace(Yt.topic, '').replace(/VEVO$|\s*(official|music|офиц\S*)$/i, '')),
  tidy(l, a) { const seen = new Set(), ak = Who.id(a.name); return l.filter(v => v.duration > 60 && v.duration < 900).sort((x, y) => y.views - x.views).filter(v => { const k = Who.id(Ext.plain(v.title)).replace(ak, ''); return k && !seen.has(k) && seen.add(k); }).slice(0, 40); },
  // Короткий вариант для миксов: один поиск на артиста
  async lite(a) {
    const key = 'yt:' + a.k, old = await DB.get('kv', key).catch(() => null), out = d => d.songs.map(v => this.make(v, { artist: a.name })); if (old && Date.now() - old.at < (this.ok ? 14 : 29) * this.day) return out(old); if (!this.ok) return null;
    const { list } = await this.look({ q: a.name + ' topic', videoCategoryId: 10, maxResults: 30 }), l = list.filter(v => this.near(a, v.channel) > .84), au = l.filter(v => v.audio), d = { songs: this.tidy(au.length > 3 ? au : l, a), cid: l.find(v => this.topic.test(v.channel))?.cid || '', ch: null, lite: true, at: Date.now() }; if (d.songs.length) await DB.put('kv', d, key).catch(() => {}); return out(d);
  },
  async top(a) {
    const key = 'yt:' + a.k, old = await DB.get('kv', key).catch(() => null), out = d => ({ songs: d.songs.map(v => this.make(v, { artist: a.name })), ch: d.ch, at: d.at }); if (old && !old.lite && Date.now() - old.at < 7 * this.day) return out(old); if (!this.ok) return old && Date.now() - old.at < 29 * this.day ? out(old) : null;
    const near = c => this.near(a, c), one = await this.look({ q: a.name + ' topic', videoCategoryId: 10, maxResults: 30 }), all = [...one.list], rank = f => { const n = new Map(); for (const v of all) if (f(v) && near(v.channel) > .84) n.set(v.cid, (n.get(v.cid) || 0) + near(v.channel) + .05); return [...n].sort((x, y) => y[1] - x[1])[0]?.[0]; };
    const cid = rank(v => this.topic.test(v.channel)); let l = cid ? (await this.look({ channelId: cid, order: 'viewCount', maxResults: 50 })).list : [];
    if (l.length < 5 || !rank(v => !this.topic.test(v.channel))) { const x = await this.look({ q: a.name, order: 'viewCount', videoCategoryId: 10, maxResults: 50 }); all.push(...x.list); if (l.length < 5) l = [...l, ...all.filter(v => near(v.channel) > .84 || Who.near(a.name, v.title.split(/\s[-–—]\s/)[0]) > .84)]; }
    const songs = this.tidy(l, a);
    const main = rank(v => !this.topic.test(v.channel)); let ch = null; if (main) { const c = (await this.api('channels', { part: 'snippet,statistics', id: main }).catch(() => null))?.items?.[0]; if (c) ch = { id: c.id, title: c.snippet.title, art: https(c.snippet.thumbnails?.medium?.url), subs: c.statistics.hiddenSubscriberCount ? 0 : +c.statistics.subscriberCount || 0, views: +c.statistics.viewCount || 0, videos: +c.statistics.videoCount || 0 }; }
    const d = { songs, cid: cid || '', ch, at: Date.now() }; if (songs.length) await DB.put('kv', d, key).catch(() => {}); return out(d);
  },
  // Данные YouTube старше 29 дней убираем: хранить их дольше 30 нельзя
  async sweep() { const old = at => Date.now() - at > 29 * this.day; for (const k of await DB.keys('kv').catch(() => [])) if (String(k).startsWith('yt:') && old((await DB.get('kv', k))?.at || 0)) await DB.del('kv', k); const s = await DB.get('kv', 'songs').catch(() => null); if (s && Object.values(s).some(x => old(x.at))) { for (const k in s) if (old(s[k].at)) delete s[k]; await DB.put('kv', s, 'songs'); } },
  async refresh() { const l = [...Lib.tracks.values()].filter(t => t.kind === 'yt' && !(t.yat > Date.now() - 25 * this.day)).slice(0, 200); if (!l.length || !this.ok || !navigator.onLine) return; const m = new Map((await this.details(l.map(t => t.id.slice(3)))).map(v => [v.id, v])); for (const t of l) { const v = m.get(t.id.slice(3)); if (v) { t.duration = v.duration; t.yat = Date.now(); await DB.put('tracks', t); } } },
  num: n => new Intl.NumberFormat('ru', { notation: 'compact', maximumFractionDigits: n < 1e4 ? 0 : 1 }).format(n),

  /* ── окошко ── */
  // Рамку нельзя переносить по странице, она перезагрузится. Поэтому она висит поверх и встаёт точно на место активного «гнезда».
  show() { const on = P.el === P.yt && !!P.yt.frame && !!P.yt.s && !P.yt.fresh && !(P.yt.paused && Ext.cur); document.body.classList.toggle('yt', on); $('#ytWin').hidden = !on; $('#yd').hidden = $('#slotDeck').hidden = !on; const t = P.cur; if (on && t) { $('#ydT').textContent = t.title; $('#ydA').textContent = [t.artist, 'YouTube'].filter(Boolean).join(', '); } if (!on) this.hint(false); this.place(); let n = 0; const go = () => { this.place(); if (n++ < 30) requestAnimationFrame(go); }; if (on) go(); Look.lens?.(); },
  place() { const b = $('#ytWin'); if (b.hidden) return; const r = (innerWidth >= 860 || $('#deck').classList.contains('open') ? $('#slotDeck') : $('#slotDock')).getBoundingClientRect(); if (r.width) Object.assign(b.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); },
  hint(v) { $('#ydH').hidden = !v; $('#deckH').hidden = !v; },
};

// Сколько раз ты включал артистов и песни: считается на этом устройстве, когда песня играет дольше 30 секунд или половины
const Plays = {
  async load() { this.d = await DB.get('kv', 'plays').catch(() => null) || { a: {}, t: {} }; },
  add(t) { if (!this.d || ['radio', 'hit'].includes(t.kind)) return; const a = Who.id(t.artist || ''); if (a) this.d.a[a] = (this.d.a[a] || 0) + 1; this.d.t[t.id] = (this.d.t[t.id] || 0) + 1; DB.put('kv', this.d, 'plays').catch(() => {}); },
  of(a) { return this.d?.a[a.k] || 0; },
};
