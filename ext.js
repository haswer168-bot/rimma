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
      return okV || okL ? r('youtube', okL ? l : v, `https://www.youtube.com/embed/${okV ? v : 'videoseries'}?playsinline=1&enablejsapi=1${okL ? '&list=' + l : ''}`) : null;
    }
    if (h === 'open.spotify.com' && (m = p.match(/\/(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{22})/))) return r('spotify', m[2], `https://open.spotify.com/embed/${m[1]}/${m[2]}`, !/track|episode/.test(m[1]));
    if (h === 'w.soundcloud.com') {
      const t = q.get('url') || ''; if (m = t.match(/^https?:\/\/api\.soundcloud\.com\/(tracks|playlists|users)\/(?:soundcloud(?::|%3A)\w+(?::|%3A))?(\d+)/)) return r('soundcloud', `${m[1]}/${m[2]}`, 'https://w.soundcloud.com/player/?url=' + encodeURIComponent(`https://api.soundcloud.com/${m[1]}/${m[2]}`), m[1] !== 'tracks');
      return /^https?:\/\/(www\.)?soundcloud\.com\//.test(t) ? this.parse(t) : null;
    }
    if (h === 'soundcloud.com') {   // трек, плейлист, профиль или его лайки
      const a = p.split('/').filter(Boolean), skip = /^(discover|stream|search|you|upload|charts|pages|settings|messages|notifications|signin|logout|terms-of-use|people|tags|feed|oembed)$/i; if (!a.length || skip.test(a[0]) || !a.every(x => /^[\w%.~-]+$/.test(x))) return null;
      const many = a.length === 1 || /^(sets|likes|tracks|albums|reposts|popular-tracks)$/.test(a[1]), path = '/' + a.join('/');
      return r('soundcloud', path, 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com' + path) + '&show_teaser=false&hide_related=true', many);
    }
    return null;
  },
  track(link, x = {}) { const e = this.parse(link); return e && Lib.note({ id: `ext:${e.svc}:${e.id}`, kind: 'ext', title: x.title || this.names[e.svc], artist: x.artist || '', album: '', duration: x.duration || 0, url: x.link || link, page: x.link || link, art: x.art || '', canSave: false }); },

  // Название и обложка из самого SoundCloud, если он отвечает
  async about(t) { if (!t.id.startsWith('ext:soundcloud:')) return; try { const d = await getScript('https://soundcloud.com/oembed?' + Q({ format: 'js', url: 'https://soundcloud.com' + t.id.slice(15) }), 7000); return { title: String(d.title || '').slice(0, 200), art: https(d.thumbnail_url) }; } catch { /* останется имя по умолчанию */ } },

  /* ── поиск клипов ── */
  // YouTube ищет официально и по ключу: 100 поисков в день на ключ. Ключ лежит только на этом устройстве.
  async youtube(q, key) {
    const d = await getJSON('https://www.googleapis.com/youtube/v3/search?' + Q({ part: 'snippet', type: 'video', videoEmbeddable: 'true', videoCategoryId: 10, maxResults: 12, q, key }), 9000, 'strict-origin-when-cross-origin'), txt = x => new DOMParser().parseFromString(String(x || ''), 'text/html').body.textContent;
    return (d.items || []).filter(v => v.id?.videoId).map(v => this.track('https://www.youtube.com/watch?v=' + v.id.videoId, { title: txt(v.snippet.title), artist: txt(v.snippet.channelTitle), art: https(v.snippet.thumbnails?.medium?.url) })).filter(Boolean);
  },
  async checkKey(key) { try { await getJSON('https://www.googleapis.com/youtube/v3/i18nLanguages?' + Q({ part: 'snippet', key }), 9000, 'strict-origin-when-cross-origin'); return ''; } catch (e) { const why = e.body?.error?.details?.find(x => x.reason)?.reason || e.body?.error?.errors?.[0]?.reason || ''; return /REFERRER/i.test(why) ? 'ключу не разрешён этот сайт' : /SERVICE_DISABLED|accessNotConfigured/i.test(why) ? 'в проекте не включён YouTube Data API v3' : e.status ? 'Google не принял ключ' : 'нет связи с Google'; } },
  async search(q) {
    const key = await DB.get('kv', 'youtube').catch(() => ''); if (key && !this.ytOff) try { const r = await this.youtube(q, key); if (r.length) return r; } catch (e) { console.warn('youtube', e.status, e.body?.error?.message || e); if (e.status === 403 || e.status === 429 || e.status === 400) { this.ytOff = true; toast(/quota/i.test(JSON.stringify(e.body || '')) ? 'Дневной лимит YouTube кончился, ищу на Rutube' : 'YouTube не принял ключ, ищу на Rutube'); } }
    return this.rutube(q);
  },
  async rutube(q) {
    const d = await getJSON('https://rutube.ru/api/search/video/?' + Q({ query: q, page: 1 }), 8000);
    return (d.results || []).filter(v => /^[0-9a-f]{32}$/.test(v.id) && !v.is_paid).map(v => this.track(`https://rutube.ru/video/${v.id}/`, { title: v.title, artist: v.author?.name || '', duration: +v.duration || 0, art: https(v.thumbnail_url) })).filter(Boolean);
  },
  plain: s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\b(feat|ft|prod)\b.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(),
  // Берём только то, что похоже на сам клип: название и артист совпали, длина песенная, не кавер и не караоке
  best(t, found) {
    const w = this.plain(t.title).split(' ').filter(Boolean), a = this.plain(t.artist).split(' ').filter(x => x.length > 1), own = this.plain(t.title + ' ' + t.artist), no = /караоке|karaoke|кавер|\bcover|ремикс|remix|минусовк|реакци|\breaction|урок|разбор|\bslowed|speed ?up|\bsped\b|\d час|\bhours?\b|концерт|\blive\b|пароди/;
    return found.find(v => { const x = this.plain(v.title), s = ` ${x} ${this.plain(v.artist)} `; return w.length && w.every(k => s.includes(` ${k} `)) && a.some(k => s.includes(` ${k} `)) && (!v.duration || v.duration > 80 && v.duration < 600 || t.kind === 'song' && t.duration && Math.abs(v.duration - t.duration) < 8) && (!no.test(v.title.toLowerCase()) || no.test(own)); });
  },
  // Найденные клипы помним 25 дней, чтобы не тратить лимит на одни и те же песни
  async clip(t) {
    if (t.kind === 'ext') return t; if (t.clip !== undefined) return t.clip; this.known ||= await DB.get('kv', 'clips').catch(() => null) || {};
    const id = Who.id(t.artist + ' ' + t.title), old = this.known[id]; if (old && Date.now() - old.at < 25 * 864e5) return t.clip = this.track(old.link, old);
    if (this.dead && (this.ytOff || !await DB.get('kv', 'youtube').catch(() => ''))) return null;
    try {
      const c = this.best(t, await this.search(`${t.artist} ${t.title}`)) || null; t.clip = c;
      if (c) { this.known[id] = { link: c.url, title: c.title, artist: c.artist, art: c.art, duration: c.duration, at: Date.now() }; const k = Object.keys(this.known); if (k.length > 500) k.sort((a, b) => this.known[a].at - this.known[b].at).slice(0, k.length - 500).forEach(x => delete this.known[x]); DB.put('kv', this.known, 'clips').catch(() => {}); }
      return c;
    } catch (e) { console.warn('clip', e); if (navigator.onLine && e instanceof TypeError) this.dead = true; return null; }
  },


  /* ── рамка ── */
  async start(t, list = [t]) {
    const k = ++this.token, c = await this.clip(t); if (k !== this.token) return 'stale'; if (!c) return 'none';
    const e = this.parse(c.url); if (!e) return 'none';
    P.pause(); this.list = list; this.i = list.indexOf(t); const f = $('#exF iframe'), was = this.cur; this.cur = { t, c, e };
    if (f && was?.e.svc === 'rutube' && e.svc === 'rutube') this.tell({ type: 'player:changeVideo', data: { id: e.id } });
    else if (f && was?.e.svc === 'youtube' && e.svc === 'youtube' && /^[\w-]{11}$/.test(e.id)) this.tellYt({ event: 'command', func: 'loadVideoById', args: [e.id] });   // та же рамка: следующий клип включится без нового касания
    else { const n = document.createElement('iframe'); n.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write'; n.allowFullscreen = true; n.referrerPolicy = 'strict-origin-when-cross-origin'; n.title = `Плеер ${this.names[e.svc]}`; n.src = e.src + (e.svc === 'youtube' ? '&autoplay=1' + (/^https?:$/.test(location.protocol) ? '&origin=' + encodeURIComponent(location.origin) : '') : ''); if (e.svc === 'youtube') n.onload = () => this.tellYt({ event: 'listening', id: 1, channel: 'widget' }); $('#exF').replaceChildren(n); }
    $('#exF').dataset.k = ['yandex', 'spotify', 'soundcloud'].includes(e.svc) ? e.tall ? 'tall' : 'bar' : 'video'; this.draw(); $('#toast').classList.remove('show'); return 'ok';
  },
  tell(m) { $('#exF iframe')?.contentWindow?.postMessage(JSON.stringify(m), 'https://rutube.ru'); },
  tellYt(m) { $('#exF iframe')?.contentWindow?.postMessage(JSON.stringify(m), 'https://www.youtube.com'); },
  close() { this.token++; this.cur = null; $('#exF').replaceChildren(); this.draw(); },
  // Включить список с первой песни, у которой нашёлся клип. Если клипов нет совсем, играет отрывок.
  async run(list) {
    this.list = list; this.i = -1; if (await this.step(1, true)) return; const t = list.find(x => x.kind === 'hit' && x.url);
    if (t) P.peek(t); toast((this.dead ? 'Клипы не отвечают' : 'Клипы целиком не нашлись') + (t ? ', играю отрывок' : ''));
  },
  async step(d, quiet) {
    const from = this.i; for (let n = from + d, tries = 0; n >= 0 && n < this.list.length && tries < 6; n += d, tries++) { const r = await this.start(this.list[n], this.list); if (r !== 'none') return true; if (this.dead) break; }
    if (!quiet) toast(d > 0 ? 'Дальше клипов не нашлось' : 'Это первый клип');
  },
  draw() {
    const c = this.cur, b = $('#ext'); b.hidden = !c; document.body.classList.toggle('ext', !!c); Yt.show(); $$('#view .tr').forEach(r => r.classList.toggle('on-ext', !!c && [c.t.id, c.c.id].includes(r.dataset.id))); if (!c) return;
    $('#exT').textContent = c.t.title; $('#exA').textContent = [c.t.artist, this.names[c.e.svc]].filter(Boolean).join(', '); $('#exP').hidden = $('#exN').hidden = this.list.length < 2; $('#exP').disabled = this.i < 1; $('#exN').disabled = this.i >= this.list.length - 1;
  },
  init() {
    addEventListener('message', e => {   // YouTube: 0 значит «видео закончилось», 101 и 150 значит «автор запретил встраивать»
      if (e.origin !== 'https://www.youtube.com' || e.source !== $('#exF iframe')?.contentWindow) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      const st = m.event === 'onStateChange' ? m.info : m.event === 'infoDelivery' ? m.info?.playerState : undefined; if (st === 1) this.playing = this.cur?.e.id; if (st === 0 && this.playing === this.cur?.e.id) { this.playing = ''; if (this.list.length > 1) this.step(1); } if (m.event === 'onError' && this.list.length > 1) { toast('Это видео нельзя встроить, включаю следующее'); this.step(1); }
    });
    addEventListener('message', e => { if (e.origin !== 'https://rutube.ru' || e.source !== $('#exF iframe')?.contentWindow) return; let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (m?.type === 'player:playComplete') this.step(1); if (m?.type === 'player:ready') this.tell({ type: 'player:play', data: {} }); });
    $('#exX').onclick = () => this.close(); $('#exN').onclick = () => this.step(1); $('#exP').onclick = () => this.step(-1);
  },
  saved: () => [...Lib.tracks.values()].filter(t => t.kind === 'ext').sort((a, b) => b.added - a.added),
};
