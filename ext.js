'use strict';
// Чужие сервисы внутри RIMMA. Играет их собственный официальный плеер в рамке: файлы мы не трогаем,
// поэтому эквалайзер, скачивание и погашенный экран тут не работают, а правила доступа у каждого сервиса свои.

const Ext = {
  cur: null, list: [], i: -1, token: 0, dead: false,
  names: { rutube: 'Rutube', vk: 'VK Видео', yandex: 'Яндекс Музыка', youtube: 'YouTube', spotify: 'Spotify', soundcloud: 'SoundCloud' },

  // Ссылка или HTML-код из «Поделиться» → адрес рамки. Собираем его сами и только для знакомых сервисов.
  parse(text) {
    const s = String(text || '').trim().slice(0, 2000), raw = (s.match(/<iframe[^>]+src=["']([^"']+)["']/i)?.[1] || s).replace(/&amp;/g, '&'); let u;
    try { u = new URL(raw.startsWith('//') ? 'https:' + raw : /^https?:/i.test(raw) ? raw : 'https://' + raw); } catch { return null; }
    const h = u.hostname.replace(/^(www|m)\./, ''), p = u.pathname, q = u.searchParams, all = p + u.search + u.hash, r = (svc, id, src, tall) => ({ svc, id, src, tall }); let m;
    if (h === 'rutube.ru' && (m = p.match(/\/(?:video|shorts|play\/embed)\/(?:private\/)?([0-9a-f]{32})/))) return r('rutube', m[1], `https://rutube.ru/play/embed/${m[1]}`);
    if (['vk.com', 'vk.ru', 'vkvideo.ru'].includes(h)) {
      const o = p.includes('video_ext.php') ? [0, q.get('oid'), q.get('id')] : all.match(/(?:video|clip)(-?\d+)_(\d+)/), k = q.get('hash') || '';
      return o && /^-?\d+$/.test(o[1]) && /^\d+$/.test(o[2]) ? r('vk', `${o[1]}_${o[2]}`, `https://vk.ru/video_ext.php?oid=${o[1]}&id=${o[2]}&hd=2${/^\w+$/.test(k) ? '&hash=' + k : ''}`) : null;
    }
    if (/^music\.yandex\.(ru|com|kz|by|uz)$/.test(h)) {
      const a = all.replace(/^\/iframe\/?#?\/?/, '/').replace('/#', '/'), b = 'https://music.yandex.ru/iframe/';
      if (m = a.match(/^\/album\/(\d+)\/track\/(\d+)/)) return r('yandex', `t${m[2]}`, `${b}album/${m[1]}/track/${m[2]}`);
      if (m = a.match(/^\/track\/(\d+)(?:\/(\d+))?/)) return r('yandex', `t${m[1]}`, `${b}${m[2] ? `album/${m[2]}/` : ''}track/${m[1]}`);
      if (m = a.match(/^\/album\/(\d+)/)) return r('yandex', `a${m[1]}`, `${b}album/${m[1]}`, 1);
      if (m = a.match(/^\/(?:users|playlist)\/([\w.@-]+)\/(?:playlists\/)?(\d+)/)) return r('yandex', `p${m[1]}-${m[2]}`, `${b}playlist/${m[1]}/${m[2]}`, 1);
      if (m = a.match(/^\/playlists?\/([\w.-]{8,80})/)) return r('yandex', `p${m[1]}`, `${b}playlists/${m[1]}`, 1);
      return null;
    }
    if (['youtube.com', 'youtu.be', 'music.youtube.com', 'youtube-nocookie.com'].includes(h)) {
      const v = h === 'youtu.be' ? p.slice(1, 12) : q.get('v') || p.match(/\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1], l = q.get('list'), okV = /^[\w-]{11}$/.test(v || ''), okL = /^[\w-]{10,60}$/.test(l || '');
      return okV || okL ? r('youtube', okL ? l : v, `https://www.youtube.com/embed/${okV ? v : 'videoseries'}?playsinline=1${okL ? '&list=' + l : ''}`) : null;
    }
    if (h === 'open.spotify.com' && (m = p.match(/\/(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{22})/))) return r('spotify', m[2], `https://open.spotify.com/embed/${m[1]}/${m[2]}`, !/track|episode/.test(m[1]));
    if (h === 'soundcloud.com' && p.split('/').filter(Boolean).length > 1) return r('soundcloud', p, 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com' + p), p.includes('/sets/'));
    return null;
  },
  track(link, x = {}) { const e = this.parse(link); return e && Lib.note({ id: `ext:${e.svc}:${e.id}`, kind: 'ext', title: x.title || this.names[e.svc], artist: x.artist || '', album: '', duration: x.duration || 0, url: x.link || link, page: x.link || link, art: x.art || '', canSave: false }); },

  /* ── поиск клипов ── */
  async search(q) {
    const d = await getJSON('https://rutube.ru/api/search/video/?' + Q({ query: q, page: 1 }), 8000);
    return (d.results || []).filter(v => /^[0-9a-f]{32}$/.test(v.id) && !v.is_paid).map(v => this.track(`https://rutube.ru/video/${v.id}/`, { title: v.title, artist: v.author?.name || '', duration: +v.duration || 0, art: https(v.thumbnail_url) })).filter(Boolean);
  },
  plain: s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(feat|ft|prod)\b.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(),
  // Берём только то, что похоже на сам клип: название и артист совпали, длина песенная, не кавер и не караоке
  best(t, found) {
    const w = this.plain(t.title).split(' ').filter(Boolean), a = this.plain(t.artist).split(' ').filter(x => x.length > 1), own = this.plain(t.title + ' ' + t.artist), no = /караоке|karaoke|кавер|\bcover|ремикс|remix|минусовк|реакци|\breaction|урок|разбор|\bslowed|speed ?up|\bsped\b|\d час|\bhours?\b|концерт|\blive\b|пароди/;
    return found.find(v => { const x = this.plain(v.title), s = ` ${x} ${this.plain(v.artist)} `; return w.length && w.every(k => s.includes(` ${k} `)) && a.some(k => s.includes(` ${k} `)) && (!v.duration || v.duration > 80 && v.duration < 600) && (!no.test(v.title.toLowerCase()) || no.test(own)); });
  },
  async clip(t) {
    if (t.kind === 'ext') return t; if (t.clip !== undefined) return t.clip; if (this.dead) return null;
    try { const c = this.best(t, await this.search(`${t.artist} ${t.title}`)) || null; t.clip = c; return c; } catch (e) { console.warn('rutube', e); if (navigator.onLine && e instanceof TypeError) this.dead = true; return null; }
  },

  /* ── рамка ── */
  async start(t, list = [t]) {
    const k = ++this.token, c = await this.clip(t); if (k !== this.token) return 'stale'; if (!c) return 'none';
    const e = this.parse(c.url); if (!e) return 'none';
    P.pause(); this.list = list; this.i = list.indexOf(t); const f = $('#exF iframe'), was = this.cur; this.cur = { t, c, e };
    if (f && was?.e.svc === 'rutube' && e.svc === 'rutube') this.tell({ type: 'player:changeVideo', data: { id: e.id } });   // та же рамка: следующий клип включится без нового касания
    else { const n = document.createElement('iframe'); n.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write'; n.allowFullscreen = true; n.referrerPolicy = 'strict-origin-when-cross-origin'; n.title = `Плеер ${this.names[e.svc]}`; n.src = e.src; $('#exF').replaceChildren(n); }
    $('#exF').dataset.k = ['yandex', 'spotify', 'soundcloud'].includes(e.svc) ? e.tall ? 'tall' : 'bar' : 'video'; this.draw(); $('#toast').classList.remove('show'); return 'ok';
  },
  tell(m) { $('#exF iframe')?.contentWindow?.postMessage(JSON.stringify(m), 'https://rutube.ru'); },
  close() { this.token++; this.cur = null; $('#exF').replaceChildren(); this.draw(); },
  // Включить список с первой песни, у которой нашёлся клип. Если клипов нет совсем, играет отрывок.
  async run(list) {
    this.list = list; this.i = -1; if (await this.step(1, true)) return; const t = list.find(x => x.kind === 'hit' && x.url);
    if (t) P.peek(t); toast((this.dead ? 'Rutube не отвечает' : 'Клипы целиком не нашлись') + (t ? ', играю отрывок' : ''));
  },
  async step(d, quiet) {
    const from = this.i; for (let n = from + d, tries = 0; n >= 0 && n < this.list.length && tries < 6; n += d, tries++) { const r = await this.start(this.list[n], this.list); if (r !== 'none') return true; if (this.dead) break; }
    if (!quiet) toast(d > 0 ? 'Дальше клипов не нашлось' : 'Это первый клип');
  },
  draw() {
    const c = this.cur, b = $('#ext'); b.hidden = !c; document.body.classList.toggle('ext', !!c); $$('#view .tr').forEach(r => r.classList.toggle('on-ext', !!c && [c.t.id, c.c.id].includes(r.dataset.id))); if (!c) return;
    $('#exT').textContent = c.t.title; $('#exA').textContent = [c.t.artist, this.names[c.e.svc]].filter(Boolean).join(', '); $('#exP').hidden = $('#exN').hidden = this.list.length < 2; $('#exP').disabled = this.i < 1; $('#exN').disabled = this.i >= this.list.length - 1;
  },
  init() {
    addEventListener('message', e => { if (e.origin !== 'https://rutube.ru' || e.source !== $('#exF iframe')?.contentWindow) return; let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (m?.type === 'player:playComplete') this.step(1); if (m?.type === 'player:ready') this.tell({ type: 'player:play', data: {} }); });
    $('#exX').onclick = () => this.close(); $('#exN').onclick = () => this.step(1); $('#exP').onclick = () => this.step(-1);
  },
  saved: () => [...Lib.tracks.values()].filter(t => t.kind === 'ext').sort((a, b) => b.added - a.added),
};
