'use strict';
// Экраны, списки, меню. Всё, что пришло из сети или из тегов, вставляется только через esc().

const ic = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`;
const plural = (n, a, b, c) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c}`;
const tr = n => plural(n, 'трек', 'трека', 'треков');
const LABELS = ['#2442e0', '#d3223f', '#8a2a86', '#0f7d8c', '#e8752a'];
const tint = s => LABELS[([...String(s)].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7) >>> 0) % LABELS.length];

let toastT; const toast = s => { const t = $('#toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 4200); };

// обложка, если её нет: цвет по артисту, рисунок дорожек по названию
const look = (a, b) => { const h = [...String(b)].reduce((x, c) => x * 33 + c.charCodeAt(0) | 0, 5) >>> 0; return `--k:${tint(a)};--x:${h % 5 * 25}%;--y:${(h >> 4) % 2 ? 100 : 0}%`; };
const art = (t, sq = '') => `<span class="art ${sq}" style="${look(t.artist || t.title, t.title)}" data-art="${esc(t.id)}"></span>`;
const cover = (u, k, sq = 'sq') => `<span class="art ${sq}" style="${look(k, k)}">${/^https:/.test(u || '') ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>`;
const row = (t, n, src) => `<div class="tr${P.cur?.id === t.id && (src !== 'q' || n === P.i) ? ' cur' : ''}${!t.saved && (t.kind === 'file' ? !Sync.has(t) : !navigator.onLine && !Off.file(t)) ? ' dim' : ''}" data-id="${esc(t.id)}" data-n="${n}" data-src="${src}"><button class="go">${art(t)}<span class="tx"><b>${esc(t.title)}</b><small>${esc([t.artist, src === 'pod' ? t.album : ''].filter(Boolean).join(', ') || KIND[t.kind] || '')}</small></span>${t.liked ? `<span class="on" title="Любимое">${ic('heart', 'f sm')}</span>` : ''}${t.saved && t.kind !== 'file' && t.kind !== 'demo' || !t.saved && Off.file(t) ? `<span class="mute" title="Скачано">${ic('save', 'sm')}</span>` : ''}${!t.saved && t.kind === 'file' ? `<span class="mute" title="На другом устройстве">${ic('far', 'sm')}</span>` : ''}<span class="dur">${t.kind === 'radio' ? 'эфир' : t.duration ? fmt(t.duration) : ''}</span></button><button class="ib" data-do="menu" aria-label="Действия: ${esc(t.title)}">${ic('more')}</button></div>`;
const list = (a, src = 'v', max = 200) => `<div class="list">${a.slice(0, max).map((t, i) => row(t, i, src)).join('')}</div>${a.length > max ? `<button class="btn alt" data-do="more" style="margin-top:14px">Показать ещё ${a.length - max}</button>` : ''}`;
const head = (h, right = '') => `<div class="head"><h1>${h}</h1>${right}</div>`;
const back = '<button class="btn alt" data-do="back" style="margin-bottom:14px;padding-left:10px">' + ic('back') + 'Назад</button>';

const UI = {
  view: 'lib', pages: [], tracks: [], max: 200, lib: { f: 'all', s: 'new', q: '' }, find: { src: 'clips', q: {}, res: {} }, hit: { cc: 'ru', all: false, c: {}, at: {}, radio: null, fresh: null }, job: 0, scroll: {},

  // переходы: раздел или открытая страница (альбом, подкаст, плейлист)
  route() {
    const h = location.hash.slice(1) || (Look.v.start !== 'auto' ? Look.v.start : Who.chosen().length ? 'hits' : 'lib'), m = h.match(/^open-(\d+)$/), pg = m && this.pages[m[1]];
    this.scroll[this.here] = $('#view').scrollTop; this.here = h; this.max = 200;
    this.view = ['lib', 'hits', 'find', 'lists', 'set'].includes(h) ? h : pg ? 'page' : 'lib'; this.page = pg || null;
    $$('nav button').forEach(b => b.dataset.v === (pg ? pg.from : this.view) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    this.draw(); $('#view').scrollTop = this.scroll[h] || 0; Look.pill();
  },
  go(h) { if (location.hash === '#' + h) this.route(); else location.hash = h; $('#deck').classList.remove('open'); Yt.show(); },
  open(pg) { pg.from = this.view === 'page' ? this.page.from : this.view; this.pages.push(pg); this.go('open-' + (this.pages.length - 1)); },
  draw() { this['v_' + this.view](); this.hydrate(); },
  refresh() { const y = $('#view').scrollTop, a = document.activeElement; if (a?.matches?.('#view input')) return this.list?.(); this.draw(); $('#view').scrollTop = y; },
  html(s) { $('#view').innerHTML = s; },

  io: null,
  hydrate(root = document) {
    this.io ||= new IntersectionObserver(es => es.forEach(async e => {
      if (!e.isIntersecting) return; this.io.unobserve(e.target); const t = Lib.get(e.target.dataset.art), u = await Lib.art(t); if (!u || e.target.firstChild) return;
      const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onerror = () => im.remove(); im.src = u; e.target.append(im);
    }), { rootMargin: '200px' });
    $$('[data-art]:empty', root).forEach(x => this.io.observe(x));
  },

  /* ── медиатека ── */
  v_lib() {
    const all = [...Lib.tracks.values()].filter(t => t.inLib);
    const top = `<div class="top"><svg class="wm" role="img" aria-label="RIMMA"><use href="#rimma"/></svg>${Sync.can() ? '<button class="link" data-do="sync"><i></i><span></span></button>' : ''}</div>`; setTimeout(() => this.linkUI());
    if (!all.length) return this.html(top + head('Медиатека') + `<div class="empty"><h3>Здесь пока пусто</h3><p>Добавь музыку с устройства: файлы скопируются в плеер и будут играть без интернета. Или найди что-нибудь в поиске и отметь сердцем.</p><div class="row"><button class="btn" data-do="files">${ic('plus')}Добавить файлы</button>${PREVIEW ? '' : '<button class="btn alt" data-do="tofind">Открыть поиск</button>'}<button class="btn alt" data-do="demo">Послушать демо</button></div><p class="mute">Демо: три коротких трека, которые плеер сочиняет сам.</p></div>`);
    const F = { all: 'Всё', like: 'Любимое', saved: 'На устройстве', radio: 'Радио', podcast: 'Подкасты' };
    this.html(top + head('Медиатека', `<button class="btn" data-do="add">${ic('plus')}Добавить</button>`) +
      `<div class="field"><input type="search" id="libQ" placeholder="Найти в медиатеке" aria-label="Найти в медиатеке" value="${esc(this.lib.q)}"><select id="libS" aria-label="Порядок" style="flex:0 0 150px">${[['new', 'Новые'], ['title', 'По названию'], ['artist', 'По артисту']].map(([k, n]) => `<option value="${k}"${k === this.lib.s ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="chips">${Object.entries(F).map(([k, n]) => `<button data-do="filter" data-k="${k}" aria-pressed="${k === this.lib.f}">${n}</button>`).join('')}</div><div id="res"></div>`);
    this.list = () => {
      const { f, s, q } = this.lib, w = q.toLowerCase().split(/\s+/).filter(Boolean);
      const a = [...Lib.tracks.values()].filter(t => t.inLib && (f === 'all' || (f === 'like' ? t.liked : f === 'saved' ? t.saved : t.kind === f)) && w.every(x => `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(x)));
      a.sort(s === 'new' ? (x, y) => y.added - x.added : (x, y) => (x[s] || 'яяя').localeCompare(y[s] || 'яяя', 'ru', { numeric: true }) || x.title.localeCompare(y.title, 'ru', { numeric: true }));
      this.tracks = a; $('#res').innerHTML = (f === 'saved' ? `<button class="btn alt" data-do="off" style="margin-bottom:10px">${ic('save', 'sm')}Запас для офлайна</button>` : '') + (a.length ? this.bar(a) + list(a, 'v', this.max) : `<p class="note">${w.length ? 'Ничего не нашлось. Попробуй короче или поищи в каталогах.' : { like: 'Отмечай треки сердцем, и они появятся здесь.', saved: 'Здесь будут твои файлы и всё, что ты скачаешь.', radio: 'Добавь станции из поиска.', podcast: 'Добавь выпуски из поиска.' }[f] || ''}</p>`); this.hydrate();
    }; this.list();
  },
  bar: a => `<div class="row" style="margin-bottom:8px;align-items:center"><button class="btn" data-do="playall">${ic('play', 'f sm')}Слушать</button><button class="btn alt" data-do="mixall">${ic('shuf', 'sm')}Вперемешку</button><span class="mute">${tr(a.length)}</span></div>`,

  /* ── хиты ── */
  async v_hits() {
    this.list = null; this.tracks = []; const H = this.hit;
    const mine = '<section class="hsec" id="hA"></section>', some = Who.chosen().length;
    if (PREVIEW) { this.html(head('Главная') + mine + '<div class="empty"><h3>На пробной странице чарта нет</h3><p>Ей закрыт доступ в интернет. Чарт и хит-радио включаются, когда выложишь плеер на свой адрес.</p></div>'); return this.hitMine(); }
    if (!navigator.onLine) { const l = Off.songs(); this.tracks = l; this.html(head('Главная') + Wave.html() + `<section class="hsec"><h2>На устройстве</h2>${l.length ? this.bar(l) + list(l, 'v', this.max) : '<p class="note">Без интернета играть пока нечего. Когда появится сеть, открой «Без интернета» и скачай запас.</p>'}</section><p class="note">Чарт, альбомы и радио вернутся вместе с интернетом.</p>`); Wave.warm(); return Wave.card(); }
    this.html(head('Главная', `<button class="btn alt" data-do="hitsNew">${ic('sync', 'sm')}Обновить</button>`) + Look.v.order.filter(k => !Look.v.hide.includes(k)).map(k => ({
      wave: Wave.html(), off: `<section class="hsec"><h2>Без интернета</h2><p class="note">${Off.job ? `Качаю запас: ${Off.job.done} из ${Off.job.n}` : Off.sum() ? 'На устройстве ' + Off.sum() : 'На устройстве пока пусто. Можно скачать запас свободной музыки'}.</p><div class="row"><button class="btn alt" data-do="off">${ic('save', 'sm')}${Off.sum() ? 'Открыть' : 'Скачать запас'}</button></div></section>`,
      mine, mixes: some ? `<section class="hsec"><div class="lhead"><h2>Собрано для тебя</h2><button class="ib" data-do="mixNew" aria-label="Собрать другие" title="Собрать другие">${ic('sync')}</button></div><div id="hX"></div></section>` : '', albums: some ? '<section class="hsec"><h2>Альбомы твоих артистов</h2><div id="hN"></div></section>' : '',
      chart: `<section class="hsec"><h2>Чарт iTunes</h2><div class="chips" role="group" aria-label="Страна">${Object.entries(Hits.lands).map(([k, n]) => `<button data-do="land" data-k="${k}" aria-pressed="${k === H.cc}">${n}</button>`).join('')}</div><div id="hC"></div></section>`,
      ext: '<section class="hsec"><h2>Из других сервисов</h2><p class="note">Вставь ссылку на песню, клип или плейлист из Яндекс Музыки, SoundCloud, VK Видео, Rutube, YouTube или Spotify, и она будет играть здесь.</p><div id="hE"></div></section>',
      radio: '<section class="hsec"><h2>Хит-радио</h2><p class="note">Популярные песни целиком, в прямом эфире.</p><div id="hR"></div></section>',
      fresh: '<section class="hsec"><h2>Новые имена</h2><p class="note">Популярное за неделю на Audius. Треки играют целиком и бесплатно.</p><div id="hF"></div></section>' })[k]).join('') || '<p class="note">На главной всё скрыто. Вернуть разделы можно в настройках, пункт «Оформление».</p>');
    if ($('.wv')) { Wave.warm(); Wave.card(); } const on = (id, f) => $(id) && f.call(this); on('#hA', this.hitMine); on('#hX', this.hitMixes); on('#hN', this.hitAlbums); on('#hE', this.hitExt); on('#hR', this.hitRadio); on('#hC', this.hitChart); on('#hF', this.hitFresh); Ext.draw();
  },
  hole: (what, again) => `<p class="note">${navigator.onLine ? what + ' не отвечает. Проверь интернет или попробуй позже.' : 'Нет интернета.'}</p><button class="btn alt" data-do="${again}">Повторить</button>`,
  async part(id, key, get, draw, name) {   // кусок страницы грузится сам по себе: если один каталог молчит, остальные работают
    const H = this.hit, el = () => this.view === 'hits' && $(id); if (!H[key]) { el().innerHTML = '<div class="spin"></div>'; try { H[key] = await get(); } catch (e) { console.warn(name, e); if (el()) el().innerHTML = this.hole(name, 'hitsNew'); return; } }
    if (el()) { el().innerHTML = draw(H[key]); this.hydrate(); }
  },
  async hitMixes(again) { this.mix = await Mixes.plan(again === true); if (this.view === 'hits' && $('#hX')) $('#hX').innerHTML = Mixes.shelf(this.mix); },
  hitAlbums() { const H = this.hit, k = Who.chosen().map(a => a.k).join(); if (H.albK !== k) { H.albK = k; H.albums = null; } return this.part('#hN', 'albums', () => Alb.fresh(), a => a.length ? `<div class="shelf">${a.map((x, i) => Alb.card(x, i, 'albNew')).join('')}</div>` : '<p class="note">Альбомы не нашлись. Попробуй раздел «Альбомы» в поиске.</p>', 'Каталог iTunes'); },
  hitRadio() { return this.part('#hR', 'radio', async () => (await Hits.radio()).map(t => Lib.note(t)), a => a.length ? `<div class="shelf">${a.map((t, i) => `<button class="card${P.cur?.id === t.id ? ' cur' : ''}" data-do="hitRadio" data-n="${i}" data-rid="${esc(t.id)}">${art(t, 'sq')}<b>${esc(t.title)}</b></button>`).join('')}</div>` : '<p class="note">Станции не нашлись, попробуй раздел «Радио» в поиске.</p>', 'Каталог радио'); },
  hitFresh() { return this.part('#hF', 'fresh', async () => (await Sources.audius.search('')).tracks.slice(0, 15).map(t => Lib.note(t)), a => { this.tracks = a; return list(a); }, 'Audius'); },
  async hitMine() {
    const c = Who.chosen(), b = () => this.view === 'hits' && $('#hA');
    if (!c.length) return void (b().innerHTML = `<div class="empty"><h3>Выбери любимых исполнителей</h3><p>Соберу из них микс и покажу похожих.</p><button class="btn" data-do="whoOpen">Выбрать</button></div>`);
    const more = this.mine?.key === c.length && this.mine.l; b().innerHTML = `<div class="lhead"><h2>Твои артисты</h2><button class="btn alt" data-do="whoOpen">Изменить</button></div><div class="shelf">${c.slice().reverse().map(a => Who.rec(a)).join('')}</div><div id="hM">${more ? this.maybe(more) : ''}</div>`; Who.watch(b());
    if (more) return; const l = await Who.maybe(); this.mine = { key: c.length, l }; if (b() && $('#hM')) { $('#hM').innerHTML = this.maybe(l); Who.watch($('#hM')); }
  },
  maybe: l => l.length ? `<h2 style="margin-top:22px">Может понравиться</h2><div class="shelf">${l.map(a => Who.rec(a)).join('')}</div>` : '',
  hitExt() { $('#hE').innerHTML = `<div class="shelf"><button class="card" data-do="extAdd"><span class="art sq flat" style="background:var(--soft);display:grid;place-items:center">${ic('plus', 'xl')}</span><b>Добавить ссылку</b></button><button class="card" data-do="scAdd"><span class="art sq flat" style="background:var(--soft);display:grid;place-items:center">${ic('lib', 'xl')}</span><b>Мой SoundCloud</b></button>${Ext.saved().map(t => `<div class="kept"><button class="card" data-do="extPlay" data-k="${esc(t.id)}">${art(t, 'sq')}<b>${esc(t.title)}</b></button><button class="shop" data-do="extMenu" data-k="${esc(t.id)}">Действия</button></div>`).join('')}</div>`; this.hydrate(); },
  // Сначала ищем клип целиком, и только если его нет, играем отрывок
  async full(t) {
    if (!Yt.clips) { const L = this.view === 'page' ? this.tracks : this.hit.c[this.hit.cc].list.map(x => Lib.note(x)); return P.playList(L, L.indexOf(t)); }
    const L = this.view === 'page' ? this.tracks : this.hit.c[this.hit.cc].list.map(x => Lib.note(x)); if (t.clip === undefined && !Ext.dead) toast(`Ищу «${t.title}» целиком`);
    if (await Ext.start(t, L) !== 'none') return; if (!t.url) return toast('Клип не нашёлся. В меню есть другие сервисы'); P.peek(t); toast(Ext.dead ? 'Клипы не отвечают, играю отрывок. В меню есть другие сервисы' : 'Клип целиком не нашёлся, играю отрывок. В меню есть другие сервисы');
  },
  async hitChart(force) {
    const H = this.hit, cc = H.cc, here = () => this.view === 'hits' && H.cc === cc; H.c[cc] ||= await DB.get('kv', 'hits:' + cc).catch(() => null); if (!here()) return;
    if (H.c[cc]) this.hitDraw(); else $('#hC').innerHTML = '<div class="spin"></div>';
    if (!force && H.c[cc] && Date.now() - H.c[cc].at < 3 * 36e5) return;
    try { H.c[cc] = await Hits.load(cc); if (here()) this.hitDraw(); } catch (e) { console.warn('chart', e); if (here() && !H.c[cc]) $('#hC').innerHTML = this.hole('Чарт iTunes', 'hitsNew'); }
  },
  hitDraw() {
    const H = this.hit, d = H.c[H.cc], n = H.all ? 50 : 10; if (!d.list.length) return void ($('#hC').innerHTML = '<p class="note">Для этой страны чарт сейчас пустой. Выбери другую.</p>');
    const mv = (t, i) => { const was = d.base?.r[t.id]; return !d.base || was === i + 1 ? '' : !was ? '<i class="up" title="Новое в чарте">нов.</i>' : was > i + 1 ? `<i class="up" title="Поднялся">↑${was - i - 1}</i>` : `<i title="Опустился">↓${i + 1 - was}</i>`; };
    $('#hC').innerHTML = `<p class="note">${d.made ? 'Обновлён ' + new Date(d.made).toLocaleDateString('ru', { day: 'numeric', month: 'long' }) + '. ' : ''}${Yt.clips ? 'Нажми на песню, и RIMMA найдёт клип целиком на YouTube или Rutube.' : Yt.has ? 'Нажми на песню, и она сыграет целиком с YouTube, дальше пойдёт весь чарт.' : 'Чтобы песни играли целиком, вставь бесплатный ключ YouTube в настройках.'} Если песня не найдётся, сыграет отрывок. Чарт и отрывки предоставлены iTunes.</p><div class="list">` + d.list.slice(0, n).map(t => Lib.note(t)).map((t, i) => `<div class="tr${P.cur?.id === t.id ? ' cur' : ''}" data-id="${esc(t.id)}" data-n="${i}" data-src="hit"><button class="go"><span class="rank">${i + 1}${mv(t, i)}</span>${art(t)}<span class="tx"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></span></button>${t.page ? `<a class="shop" href="${esc(t.page)}" target="_blank" rel="noopener" aria-label="Открыть в iTunes">iTunes</a>` : ''}<button class="ib" data-do="menu" aria-label="Действия: ${esc(t.title)}">${ic('more')}</button></div>`).join('') + `</div>${d.list.length > n ? `<button class="btn alt" data-do="hitsAll" style="margin-top:12px">Показать все ${d.list.length}</button>` : ''}`; this.hydrate();
  },
  extMenu(t) { const kept = Lib.tracks.has(t.id); this.sheet(`<h3>${esc(t.title)}</h3><p class="note">${esc([t.artist, Ext.names[t.id.split(':')[1]]].filter(Boolean).join(', '))}</p>${kept ? `<button class="it" data-do="extName" data-k="${esc(t.id)}">${ic('edit')}Переименовать</button>` : `<button class="it" data-do="extKeep" data-k="${esc(t.id)}">${ic('plus')}Сохранить на главную</button>`}${/^https:/.test(t.page || '') ? `<a class="it" style="color:inherit;text-decoration:none" href="${esc(t.page)}" target="_blank" rel="noopener">${ic('link')}Открыть в сервисе</a>` : ''}${kept ? `<button class="it" data-do="extDel" data-k="${esc(t.id)}">${ic('bin')}Убрать с главной</button>` : ''}`); },
  // Страница исполнителя
  async artist(p) {
    const a = p.a, on = Who.has(a), top = () => back + `<div class="hero who">${Who.rec({ ...a, name: a.name })}<div><h1>${esc(a.name)}</h1><div class="row">${p.songs?.length ? `<button class="btn" data-do="whoPlay">${ic('play', 'f sm')}Слушать</button>` : ''}<button class="btn alt" data-do="whoFav">${Who.has(a) ? 'Убрать из своих' : 'В свои артисты'}</button></div></div></div>`;
    const body = () => { this.tracks = p.songs || []; this.html(top() + (p.songs ? p.songs.length ? (p.songs[0].kind === 'yt' ? this.popular(p) : `<section class="hsec"><h2>Популярное</h2><div class="list">${p.songs.slice(0, this.max > 200 || p.all ? 40 : 10).map((t, i) => `<div class="tr${P.cur?.id === t.id ? ' cur' : ''}" data-id="${esc(t.id)}" data-n="${i}" data-src="hit"><button class="go">${art(t)}<span class="tx"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></span></button>${t.kind === 'hit' && t.page ? `<a class="shop" href="${esc(t.page)}" target="_blank" rel="noopener">iTunes</a>` : ''}<button class="ib" data-do="menu" aria-label="Действия: ${esc(t.title)}">${ic('more')}</button></div>`).join('')}</div>${p.songs.length > 10 && !p.all ? '<button class="btn alt" data-do="whoAll" style="margin-top:12px">Показать все</button>' : ''}<p class="note" style="margin-top:12px">Песни и отрывки предоставлены iTunes, целиком играет клип с YouTube или Rutube.</p></section>`) : `<p class="note">Песни не загрузились.</p><button class="btn alt" data-do="hitClips" data-k="${esc(a.name)}" style="margin-bottom:20px">Поискать клипы</button>` : '<div class="spin"></div>') + this.discs(p) + `<section class="hsec"><h2>Похожие</h2><div class="recs">${p.sim ? p.sim.slice(0, 18).map(x => Who.rec(x)).join('') || '<p class="note">Похожих не нашлось.</p>' : '<div class="spin"></div>'}</div></section>`); Who.watch($('#view')); this.hydrate(); Ext.draw(); };
    body(); if (p.songs && p.sim && p.albums || p.busy) return; p.busy = true; const upd = () => this.page === p && body();
    await Promise.all([p.songs || Who.songs(a).catch(() => []).then(l => { p.songs = l; upd(); }), p.albums || Alb.list(a).catch(() => []).then(l => { p.albums = l; upd(); }), p.sim || Who.like(a).catch(() => []).then(l => { p.sim = l; upd(); })]); p.busy = false;
  },
  // Популярное по прослушиваниям и цифры канала. Числа показываем как есть: правила YouTube запрещают выводить из них свои рейтинги.
  popular(p) {
    const a = p.a, st = a.stat, c = st?.ch, L = p.songs.slice(0, p.all ? 40 : 10), top = L[0].views || 1, n = Plays.of(a), d = new Date(st?.at || Date.now()).toLocaleDateString('ru', { day: 'numeric', month: 'long' });
    return `<section class="hsec"><div class="nums">${c?.subs ? `<div><b>${Yt.num(c.subs)}</b><span>подписчиков</span></div>` : ''}${c?.views ? `<div><b>${Yt.num(c.views)}</b><span>просмотров</span></div>` : ''}<div><b>${Yt.num(L[0].views)}</b><span>у главного хита</span></div>${n ? `<div><b>${n}</b><span>${plural(n, 'раз', 'раза', 'раз').replace(/^\d+ /, '')} включал ты</span></div>` : ''}</div><p class="note" style="margin:0">Данные ${c ? `<a class="on" href="https://www.youtube.com/channel/${esc(c.id)}" target="_blank" rel="noopener">YouTube</a>` : 'YouTube'}, ${d}. ${n ? 'Твои включения считает RIMMA на этом устройстве.' : ''}</p></section>
      <section class="hsec"><h2>Популярное</h2><p class="note">По числу прослушиваний на YouTube.</p><div class="list pop">${L.map((t, i) => `<div class="tr${P.cur?.id === t.id ? ' cur' : ''}" data-id="${esc(t.id)}" data-n="${i}" data-src="v"><button class="go"><span class="rank">${i + 1}</span>${art(t)}<span class="tx"><b>${esc(t.title)}</b><small>${fmt(t.duration)}</small><i style="width:${Math.max(2, t.views / top * 100).toFixed(1)}%"></i></span><span class="dur" title="Прослушиваний на YouTube">${Yt.num(t.views || 0)}</span></button><button class="ib" data-do="menu" aria-label="Действия: ${esc(t.title)}">${ic('more')}</button></div>`).join('')}</div>${p.songs.length > 10 && !p.all ? '<button class="btn alt" data-do="whoAll" style="margin-top:12px">Показать все</button>' : ''}</section>`;
  },
  discs(p) {
    if (!p.albums) return '<section class="hsec"><h2>Альбомы</h2><div class="spin"></div></section>'; const l = p.albums.map((a, i) => [a, i]), part = (h, f, max) => { const x = l.filter(([a]) => f(a)).slice(0, max); return x.length ? `<section class="hsec"><h2>${h}</h2><div class="shelf">${x.map(([a, i]) => Alb.card(a, i, 'albArt')).join('')}</div></section>` : ''; };
    return part('Альбомы', a => a.kind !== 'single', 40) + part('Синглы', a => a.kind === 'single', 30);
  },
  // Собранный альбом
  async mixPage(p) {
    const m = p.m, len = () => { const n = Math.round(p.tracks.reduce((a, t) => a + (t.kind === 'hit' ? 180 : t.duration || 180), 0) / 60); return n > 59 ? `${Math.floor(n / 60)} ч ${n % 60} мин` : n + ' мин'; }, top = () => back + `<div class="hero">${Mixes.face(m)}<div><h1>${esc(m.title)}</h1><p class="mute">${esc(m.cast?.length ? Mixes.names(m.cast) : m.sub)}</p>${p.tracks?.length ? `<p class="mute">${plural(p.tracks.length, 'песня', 'песни', 'песен')}, ${len()}</p>` : ''}</div></div>`;
    if (!p.tracks) { this.html(top() + '<div class="spin" role="status" aria-label="Собираю"></div>'); const l = await Mixes.make(m, p.again).catch(e => { console.warn('mix', e); return []; }); p.again = false; p.tracks = l; if (this.page !== p) return; }
    this.tracks = p.tracks; this.html(top() + (p.tracks.length ? `<div class="row" style="margin-bottom:10px"><button class="btn" data-do="playall">${ic('play', 'f sm')}Слушать</button><button class="btn alt" data-do="mixKeep">${ic('plus', 'sm')}В мои плейлисты</button><button class="btn alt" data-do="mixAgain">${ic('sync', 'sm')}Другие песни</button></div>` + list(p.tracks, 'v', this.max) : `<div class="empty"><h3>Песни не нашлись</h3><p>${m.bg ? 'Добавь свои файлы в медиатеку или проверь интернет.' : 'Проверь интернет и попробуй ещё раз.'}</p><button class="btn" data-do="mixAgain">Повторить</button></div>`)); this.hydrate();
  },
  apps(t) {
    const q = encodeURIComponent(`${t.artist} ${t.title}`), go = (u, n) => `<a class="it" data-app style="color:inherit;text-decoration:none" href="${esc(u)}" target="_blank" rel="noopener">${ic('link')}${n}</a>`, id = t.kind === 'yt' ? t.id.slice(3) : Yt.got.get(t.id)?.id.slice(3);
    this.sheet(`<h3>${esc(t.title)}</h3><p class="note">Откроется в приложении, если оно установлено. Там песня может играть и с погашенным экраном, это решает само приложение.</p>${go(id ? 'https://music.youtube.com/watch?v=' + id : 'https://music.youtube.com/search?q=' + q, 'YouTube Music')}${go('https://open.spotify.com/search/' + q, 'Spotify')}${go('https://music.yandex.ru/search?text=' + q, 'Яндекс Музыка')}${go('https://music.apple.com/search?term=' + q, 'Apple Music')}`);
  },
  hitMenu(t) {
    const q = encodeURIComponent(`${t.artist} ${t.title}`), go = (u, n) => `<a class="it" style="color:inherit;text-decoration:none" href="${esc(u)}" target="_blank" rel="noopener">${ic('link')}${n}</a>`;
    this.sheet(`<h3>${esc(t.title)}</h3><p class="note">${esc(t.artist)}</p><button class="it" data-do="hitClips" data-k="${esc(t.artist + ' ' + t.title)}">${ic('find')}${Yt.clips ? 'Все клипы с этой песней' : 'Все версии этой песни'}</button>${t.url ? `<button class="it" data-do="hitPeek" data-k="${esc(t.id)}">${ic('play')}Отрывок 30 секунд</button>` : ''}${go('https://vkvideo.ru/?q=' + q, 'Найти на VK Видео')}${go('https://www.youtube.com/results?search_query=' + q, 'YouTube')}${go('https://music.yandex.ru/search?text=' + q, 'Яндекс Музыка')}${go('https://open.spotify.com/search/' + q, 'Spotify')}${t.page ? go(t.page, 'iTunes и Apple Music') : ''}<button class="it" data-do="artistBy" data-k="${esc(t.artist)}">${ic('lib')}Страница артиста</button><button class="it" data-do="hitFind" data-k="${esc(t.artist)}">${ic('find')}Поискать артиста на Audius</button>`);
  },

  /* ── поиск ── */
  v_find() {
    const s = this.find.src, S = Sources[s], q = this.find.q[s] || ''; this.list = null;
    this.html(head('Поиск') + `<div class="chips" role="group" aria-label="Где искать">${Object.entries(Sources).map(([k, v]) => `<button data-do="src" data-k="${k}" aria-pressed="${k === s}">${v.name}</button>`).join('')}</div>
      <form class="field" id="findF"><input type="search" id="findQ" enterkeyhint="search" placeholder="${S.hint}" aria-label="${S.hint}" value="${esc(q)}"><button class="btn">Найти</button></form>
      <div class="chips">${S.chips.map(c => `<button data-do="tag" data-k="${esc(c)}" aria-pressed="${c === q}">${esc(c)}</button>`).join('')}</div><p class="note">${S.about}</p><div id="res"></div>`);
    if (PREVIEW) { $('#res').innerHTML = '<div class="empty"><h3>На пробной странице поиск выключен</h3><p>Ей закрыт доступ к музыкальным каталогам. Поиск, радио и подкасты включаются, когда выложишь плеер на свой адрес: инструкция лежит в архиве.</p></div>'; return; }
    const r = this.find.res[s]; r ? this.found(r) : this.search();
  },
  async search() {
    const s = this.find.src, q = (this.find.q[s] || '').trim(), job = ++this.job; $('#res').innerHTML = '<div class="spin" role="status" aria-label="Ищу"></div>';
    try { const r = await Sources[s].search(q); if (r.tracks) r.tracks = r.tracks.map(t => Lib.note(t)); if (!r.needKey) this.find.res[s] = r; if (job === this.job && this.view === 'find') this.found(r); }
    catch (e) { console.warn(s, e); if (job === this.job && this.view === 'find') $('#res').innerHTML = `<div class="empty"><h3>${navigator.onLine ? Sources[s].name + ' не отвечает' : 'Нет интернета'}</h3><p>${navigator.onLine ? 'Каталог может быть перегружен или недоступен в твоей сети. Повтори или попробуй другой источник.' : 'Твои файлы и скачанные треки играют и так, они в медиатеке.'}</p><button class="btn" data-do="again">Повторить</button></div>`; }
  },
  found(r) {
    if (r.needYt) { $('#res').innerHTML = '<div class="empty"><h3>Нужен ключ YouTube</h3><p>Он бесплатный, настроить его можно минут за пять. После этого любая песня будет играть целиком.</p><button class="btn" data-do="toset">Открыть настройки</button></div>'; return; }
    if (r.needKey) { $('#res').innerHTML = `<div class="empty"><h3>Нужен ключ Jamendo</h3><p>Он бесплатный: заведи аккаунт разработчика на devportal.jamendo.com, создай приложение и вставь его Client ID в настройках.</p><button class="btn" data-do="toset">Открыть настройки</button></div>`; return; }
    this.tracks = r.tracks || [];
    if (r.who) { $('#res').innerHTML = r.who.length ? `<div class="recs">${r.who.map(a => Who.rec(a)).join('')}</div>` : '<p class="note">Никого не нашлось. Попробуй написать иначе, например латиницей.</p>'; return Who.watch($('#res')); }
    $('#res').innerHTML = r.albums ? r.albums.length ? `<div class="grid">${r.albums.map((a, i) => `<button class="card" data-do="album" data-n="${i}">${cover(a.art, a.title)}<b>${esc(a.title)}</b><small>${esc(a.artist)}</small></button>`).join('')}</div>` : `<p class="note">${this.find.src === 'albums' ? this.find.q.albums ? 'Ничего не нашлось. Попробуй написать латиницей или только название.' : 'Напиши артиста или альбом. А если выберешь своих артистов на главной, здесь будет их новое.' : 'Ничего не нашлось. Попробуй другое слово, лучше по-английски.'}</p>` : r.tracks.length ? list(r.tracks) : '<p class="note">Ничего не нашлось. Попробуй другое слово или источник.</p>'; this.hydrate();
  },

  /* ── альбом, подкаст, плейлист ── */
  async v_page() {
    const p = this.page; this.list = null; if (p.type === 'list') return this.playlist(p); if (p.type === 'artist') return this.artist(p); if (p.type === 'off') { this.html(Off.page()); return this.hydrate(); } if (p.type === 'mix') return this.mixPage(p); if (p.type === 'look') return this.html(Look.page());
    const a = p.album, pod = a.src === 'podcast', cat = a.src === 'albums', top = back + `<div class="hero">${cover(a.art, a.title)}<div><h1>${esc(a.title)}</h1><p class="mute">${cat ? `<button class="on" data-do="artistBy" data-k="${esc(a.artist)}">${esc(a.artist)}</button>${a.year ? ', ' + esc(a.year) : ''}` : esc([a.artist, a.year].filter(Boolean).join(', '))}</p>${cat && a.page ? `<a href="${esc(a.page)}" target="_blank" rel="noopener" class="mute">${a.dz ? 'Deezer' : 'iTunes'}</a>` : ''}${a.lic ? `<a href="${esc(a.lic)}" target="_blank" rel="noopener" class="on">Лицензия</a>` : ''}</div></div>`;
    if (!p.tracks) {
      this.html(top + '<div class="spin"></div>');
      try { p.tracks = (await Sources[a.src].open(a)).map(t => Lib.note(t)); } catch (e) { console.warn(e); if (this.page === p) this.html(top + '<div class="empty"><h3>Список не загрузился</h3><p>Проверь интернет и попробуй ещё раз.</p><button class="btn" data-do="redraw">Повторить</button></div>'); return; }
      if (this.page !== p) return;
    }
    this.tracks = p.tracks; this.html(top + (p.tracks.length ? `<div class="row" style="margin-bottom:10px"><button class="btn" data-do="playall">${ic('play', 'f sm')}Слушать</button>${pod ? '' : `<button class="btn alt" data-do="albumlist">${ic('plus', 'sm')}В плейлист</button>${cat ? `<button class="btn alt" data-do="mixall">${ic('shuf', 'sm')}Вперемешку</button>` : `<button class="btn alt" data-do="saveall">${ic('save', 'sm')}Скачать всё</button>`}`}</div>` + list(p.tracks, pod ? 'pod' : 'v', this.max) : `<p class="note">${cat ? 'Каталог не отдал список песен этого альбома.' : 'Тут нет файлов, которые умеет играть браузер.'}</p>`)); this.hydrate();
  },
  liked: () => [...Lib.tracks.values()].filter(t => t.liked).sort((a, b) => b.added - a.added),
  v_lists() {
    this.list = null; const L = this.liked();
    this.html(head('Плейлисты', `<button class="btn" data-do="newlist">${ic('plus')}Новый плейлист</button>`) + `<div class="grid"><button class="card" data-do="list" data-k="like"><span class="art sq" style="background:var(--deck);color:var(--deckink);display:grid;place-items:center">${ic('heart', 'f xl')}</span><b>Любимое</b><small>${tr(L.length)}</small></button>${Lib.lists.map(p => { const t = Lib.get(p.items.find(i => Lib.get(i)?.art || Lib.get(i)?.artKey) || p.items[0]); return `<button class="card" data-do="list" data-k="${esc(p.id)}">${t ? art(t, 'sq') : cover('', p.name)}<b>${esc(p.name)}</b><small>${tr(p.items.length)}</small></button>`; }).join('')}</div>`);
  },
  playlist(pg) {
    const like = pg.id === 'like', p = like ? { name: 'Любимое' } : Lib.lists.find(x => x.id === pg.id); if (!p) return this.go('lists');
    const a = like ? this.liked() : p.items.map(i => Lib.get(i)).filter(Boolean); this.tracks = a;
    this.html(back + head(esc(p.name), like ? '' : `<div class="row"><button class="ib" data-do="rename" aria-label="Переименовать">${ic('edit')}</button><button class="ib" data-do="dellist" aria-label="Удалить плейлист">${ic('bin')}</button></div>`) + (a.length ? this.bar(a) + list(a, like ? 'v' : 'pl', this.max) : `<div class="empty"><h3>Пока пусто</h3><p>${like ? 'Отметь трек сердцем, и он появится здесь.' : 'Открой меню у любого трека и выбери «В плейлист».'}</p></div>`));
  },

  /* ── настройки ── */
  async v_set() {
    this.list = null; const key = await DB.get('kv', 'jamendo').catch(() => '') || '', yt = await DB.get('kv', 'youtube').catch(() => '') || '', e = await navigator.storage?.estimate?.().catch(() => null), app = matchMedia('(display-mode:standalone)').matches || navigator.standalone, n = [...Lib.tracks.values()].filter(t => t.saved).length; if (this.view !== 'set') return;
    const mb = b => b > 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' ГБ' : Math.round(b / 1e6) + ' МБ';
    const bg = PREVIEW || !Bg.phone ? '' : `<section class="set"><h3>Музыка в фоне</h3><p>Когда гаснет экран, YouTube замолкает: в фоне он играет только в своём приложении. RIMMA в этот момент включит другое, а когда вернёшься, предложит продолжить песню.</p><div class="chips" role="group" aria-label="Что включать в фоне">${Object.entries(Bg.names).map(([k, n]) => `<button data-do="bgMode" data-k="${k}" aria-pressed="${k === Bg.mode}">${n}</button>`).join('')}</div><p class="mute">«Моя музыка» это твои файлы и всё скачанное. Если их нет, заиграет Audius.</p></section>`,
      sp = PREVIEW ? '' : `<section class="set"><h3>Перенести из Spotify</h3><p>Лайки, плейлисты и любимые артисты. Premium не нужен.</p><ol><li>Войди на <a class="on" href="https://www.spotify.com/account/privacy/" target="_blank" rel="noopener">страницу приватности Spotify</a> и запроси «Account data»</li><li>Через несколько дней ссылка на архив придёт на почту</li><li>Скачай архив и выбери его здесь, распаковывать не нужно</li></ol><div class="row"><button class="btn" data-do="spPick">Выбрать архив</button></div><p class="mute">Архив читается на этом устройстве и никуда не отправляется. Подойдёт и таблица CSV с песнями.</p></section>`;
    this.html(head('Настройки') + `<section class="set"><h3>Оформление</h3><p>Цвета, жидкое стекло, фон, пластинка, шрифты и состав главной.</p><div class="row"><button class="btn" data-do="look">${ic('look', 'sm')}Настроить вид</button></div></section>` + bg + (Sync.can() ? '<section class="set" id="syncBox"></section>' : '') + sp + (app || PREVIEW ? '' : `<section class="set"><h3>Поставить как приложение</h3>${IOS ? '<ol><li>Открой эту страницу в Safari</li><li>Нажми «Поделиться», потом «На экран Домой»</li><li>Запускай RIMMA с иконки, там же добавляй музыку</li></ol><p class="mute">Музыку добавляй уже из приложения: у него своё хранилище, отдельное от вкладки Safari.</p>' : '<p>В Chrome или Edge нажми значок установки справа в адресной строке. Плеер откроется отдельным окном и будет работать без интернета.</p>'}</section>`) +
      `<section class="set"><h3>Память</h3><p>На устройстве ${tr(n)}${e?.usage ? `, занято ${mb(e.usage)}` : ''}${e?.quota ? ` из доступных ${mb(e.quota)}` : ''}.</p><p class="mute">Музыка лежит только в этом браузере. Если очистить данные сайта, она удалится, поэтому исходные файлы лучше сохранить.</p></section>` +
      (PREVIEW ? '' : `<section class="set"><h3>Запасная копия</h3><p>Файл хранит плейлисты, лайки и найденное в каталогах, без самих песен. Пригодится, если устройства не могут связаться или ты сменил телефон.</p><div class="row"><button class="btn" data-do="export">Сохранить в файл</button><button class="btn alt" data-do="import">Загрузить из файла</button></div></section>
      <section class="set" id="ytBox"><h3>Ключ YouTube</h3><p>С ним песни из чарта, поиска и у артистов играют целиком. Ключ бесплатный, хватает на 100 поисков в день, найденное запоминается.</p><ol><li>Открой <a class="on" href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3 в Google Cloud</a>, создай проект и нажми Enable</li><li>В разделе Credentials создай API key</li><li>В настройках ключа выбери Websites и впиши <b>${esc(location.origin)}/*</b>, в API restrictions оставь только YouTube Data API v3</li></ol><form class="field" id="ytF" style="margin:0"><input type="text" id="ytKey" autocomplete="off" spellcheck="false" aria-label="Ключ YouTube" placeholder="API key" value="${esc(yt)}"><button class="btn">Сохранить ключ</button></form><p class="mute" id="ytN">Ключ хранится только на этом устройстве.</p><div class="line"><span><b>Показывать клипы</b><br><span class="mute">Выключено: играют аудиоверсии с обложкой в маленьком окошке</span></span><button class="sw" role="switch" data-do="ytClips" aria-checked="${Yt.clips}" aria-label="Показывать клипы"></button></div></section>
      <section class="set"><h3>Ключ Jamendo</h3><p>Client ID с <a class="on" href="https://devportal.jamendo.com" target="_blank" rel="noopener">devportal.jamendo.com</a>. Хранится только на этом устройстве.</p><form class="field" id="keyF" style="margin:0"><input type="text" id="jamKey" autocomplete="off" aria-label="Client ID Jamendo" placeholder="Client ID" value="${esc(key)}"><button class="btn">Сохранить ключ</button></form></section>`) +
      `<section class="set"><h3>Горячие клавиши</h3><p>Пробел: пауза. Стрелки влево и вправо: перемотка на 10 секунд. N и P: следующий и предыдущий трек. L: в любимое.</p></section>`); this.linkUI();
  },

  /* ── связь устройств ── */
  linkUI() {
    const s = Sync, ok = s.peers.size, l = $('.link'); if (l) { $('span', l).textContent = s.text(); l.className = 'link' + (!s.key ? ' new' : s.busy ? ' go' : ok ? ' ok' : ''); }
    const b = $('#syncBox'); if (!b) return;
    if (!s.key) { b.innerHTML = `<h3>Связать компьютер и телефон</h3><p>Плейлисты, лайки и сами песни станут общими. Аккаунт не нужен: устройства копируют музыку напрямую друг с друга.</p><div class="row"><button class="btn" data-do="pairShow">Показать код</button><button class="btn alt" data-do="pairEnter">Ввести код</button></div><p class="mute">На одном устройстве покажи код, на другом введи его. Оба должны быть в интернете, лучше в одной сети Wi-Fi.</p>`; return; }
    const far = s.missing().length, when = s.last ? new Date(s.last).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
    b.innerHTML = `<h3>Синхронизация</h3><p><b>${esc(s.text())}</b>${s.busy ? `<br>«${esc(s.busy.title)}»` : ok ? far ? `<br>Ещё не скопировано: ${tr(far)}` : '<br>Всё совпадает' : ''}</p>${s.full ? '<p>Копирование остановлено: на устройстве мало места.</p>' : ''}<p class="mute">${ok ? '' : 'Открой RIMMA на обоих устройствах, и они соединятся сами. '}${when ? `Последний обмен: ${when}.` : ''}</p>
      <div class="line"><span><b>Копировать песни сюда</b><br><span class="mute">Если выключить, песня скопируется, когда ты её включишь</span></span><button class="sw" role="switch" data-do="syncCopy" aria-checked="${s.copy}" aria-label="Копировать песни сюда"></button></div>
      <div class="row"><button class="btn" data-do="syncNow">${ic('sync', 'sm')}Обновить сейчас</button><button class="btn alt" data-do="pairShow">Добавить устройство</button><button class="btn alt" data-do="syncOff">Отвязать</button></div>`;
  },

  /* ── проигрыватель ── */
  sync() {
    if (P.want && Ext.cur) Ext.close(); document.body.classList.toggle('playing', P.want && !P.busy); const t = P.cur, btn = P.want ? 'pause' : 'play', lab = P.want ? 'Пауза' : 'Играть';
    Yt.show(); for (const b of [$('#play'), $('#miniPlay'), $('#ydP')]) { $('use', b).setAttribute('href', '#i-' + btn); b.setAttribute('aria-label', lab); }
    $('#shuf').classList.toggle('yes', P.shuffle); $('#shuf').setAttribute('aria-pressed', P.shuffle); $('#rep').classList.toggle('yes', P.repeat !== 'off'); $('#rep').setAttribute('aria-label', { off: 'Повтор выключен', all: 'Повтор списка', one: 'Повтор трека' }[P.repeat]); $('#rep').dataset.one = P.repeat === 'one' ? '1' : '';
    $('#prev').disabled = !t; $('#next').disabled = !(P.i + 1 < P.queue.length || P.repeat === 'all' && P.queue.length || Wave.on); $('#miniNext').disabled = $('#ydN').disabled = $('#next').disabled; $('#play').disabled = !t;
    $('#rate').textContent = String(P.rate).replace('.', ',') + '×'; $('#sleep span').textContent = P.sleepEnd ? 'До конца трека' : P.sleepAt ? 'До ' + new Date(P.sleepAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' }) : 'Таймер сна';
    $('#mini').hidden = !t; $('#nMore').disabled = !t; $('#nLike').disabled = !t || t.kind === 'hit'; $('#vol').value = P.vol * 100; $('#vol').style.setProperty('--v', P.vol * 100 + '%');
    if (t) {
      $('#nT').textContent = t.title; $('#nA').textContent = P.busy ? 'Загружаю…' : t.kind === 'hit' || t.kind === 'song' && P.el !== P.yt && P.el.getAttribute('src') ? 'Отрывок iTunes. ' + t.artist : [t.artist, t.album].filter(Boolean).join(', ') || KIND[t.kind]; $('#nLike svg').classList.toggle('f', !!t.liked); $('#nLike').setAttribute('aria-label', t.liked ? 'Убрать из любимого' : 'В любимое'); document.title = P.want ? `${t.title} · RIMMA` : 'RIMMA';
      const key = t.id + t.title + t.artist; if (this.shown !== key) { this.shown = key; $('#miniOpen').innerHTML = `${art(t)}<span class="tt"><b>${esc(t.title)}</b><small>${esc(t.artist || KIND[t.kind])}</small></span>`; this.hydrate($('#mini')); Disc.track(t); Look.track(t); }
      $$('#view .tr').forEach(r => r.classList.toggle('cur', r.dataset.id === t.id || !!t.hit && r.dataset.id === t.hit)); $$('#hR .card').forEach(r => r.classList.toggle('cur', r.dataset.rid === t.id));
    }
    this.queue(); this.fxUI(); this.tick(); Wave.card();
  },
  tick() {
    const d = P.dur(), c = P.el.getAttribute('src') ? P.time() : P.resumeAt || 0, k = P.live || !d ? 0 : c / d, s = $('#seek');
    if (!Disc.drag && !this.seeking) { s.value = k * 1000; s.style.setProperty('--v', k * 100 + '%'); $('#tC').textContent = P.live && P.cur ? 'Прямой эфир' : fmt(c); }
    s.disabled = !P.cur || P.live || !d; s.setAttribute('aria-valuetext', `${fmt(c)} из ${fmt(d)}`); $('#tD').textContent = P.live && P.cur ? '' : fmt(d); $('#mini').style.setProperty('--p', k * 100 + '%'); Disc.tick();
  },
  queue() {
    if ($('#pQueue').hidden) return; const sig = P.queue.map(t => t.id).join() + P.i + P.tag; if (this.qsig === sig) return; this.qsig = sig; const from = Math.max(0, P.i - 3);
    $('#queue').innerHTML = (Wave.on ? '<p>Играет волна. Песни добавляются сами, лайки и пропуски её учат.</p>' : '') + (P.queue.length ? P.queue.slice(from, from + 150).map((t, i) => row(t, from + i, 'q')).join('') : '<p>Очередь пуста. Включи трек из медиатеки или поиска.</p>'); this.hydrate($('#queue'));
  },
  fxUI() {
    $('#fx').setAttribute('aria-checked', P.fx); $('#bands').classList.toggle('off', !P.fx);
    $('#fxNote').textContent = P.el === P.yt ? 'YouTube не разрешает обрабатывать звук, эквалайзер работает с твоими файлами' : P.fx ? P.cur?.noFx ? 'Этот источник не разрешает обработку звука, играю как есть' : IOS ? 'При погасшем экране отключается' : '' : 'Выключен';
    $$('#presets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === P.preset)); $('#mono').setAttribute('aria-checked', P.mono); Eq.acts(); Eq.ui();
  },
  buildEq() {
    Eq.build();
  },
  pane(id) { $$('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.pane === id)); $$('.pane').forEach(p => p.hidden = p.id !== id); this.qsig = ''; this.queue(); if (id === 'pDisc') Disc.fit(); },

  /* ── окна ── */
  // каждое окно это новый <dialog>: событие close приходит с задержкой и не должно достаться следующему окну
  sheet(html) { const old = $('#dlg'), d = document.createElement('dialog'); d.id = 'dlg'; d.innerHTML = html; if (old.open) old.close(); old.replaceWith(d); d.showModal(); return d; },
  ask(title, val = '', ok = 'Сохранить', type = 'text', hint = '') {
    return new Promise(res => { const d = this.sheet(`<form method="dialog"><h3>${esc(title)}</h3>${hint ? `<p class="note">${esc(hint)}</p>` : ''}<input type="${type}" id="askV" required value="${esc(val)}" aria-label="${esc(title)}"><div class="row" style="margin-top:14px"><button class="btn" value="ok">${ok}</button><button class="btn alt" value="" formnovalidate>Отмена</button></div></form>`); $('#askV').select(); d.returnValue = ''; d.addEventListener('close', () => res(d.returnValue === 'ok' ? $('#askV', d).value.trim() : ''), { once: true }); });
  },
  confirm(title, text, ok) { return new Promise(res => { const d = this.sheet(`<form method="dialog"><h3>${esc(title)}</h3><p class="note">${esc(text)}</p><div class="row"><button class="btn" value="ok">${ok}</button><button class="btn alt" value="">Отмена</button></div></form>`); d.returnValue = ''; d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }); }); },
  linked: t => !!Lib.tracks.get(Off.links[t.id])?.saved,
  menu(t, src, n) {
    if (t.kind === 'hit') return this.hitMenu(t); if (t.kind === 'ext') return this.extMenu(t);
    const pl = src === 'pl' ? Lib.lists.find(x => x.id === this.page?.id) : null, it = (k, i, s) => `<button class="it" data-act="${k}">${ic(i)}${s}</button>`;
    const d = this.sheet(`<h3>${esc(t.title)}</h3><p class="note">${esc([t.artist, KIND[t.kind]].filter(Boolean).join(', '))}</p>` + it('like', 'heart', t.liked ? 'Убрать из любимого' : 'В любимое') + it('list', 'list', 'В плейлист') + (src === 'q' ? n !== P.i ? it('drop', 'bin', 'Убрать из очереди') : '' : it('next', 'next', 'Играть следующим') + it('last', 'plus', 'В конец очереди')) +
      (['yt', 'song'].includes(t.kind) ? it('who', 'lib', 'Страница артиста') + it('apps', 'link', 'Слушать в другом приложении') + (this.linked(t) ? it('unlink', 'bin', 'Отвязать мой файл') : Off.file(t) ? '' : it('link', 'save', 'Добавить мой файл этой песни')) : '') + (t.inLib ? '' : it('keep', 'lib', 'Добавить в медиатеку')) + (!t.saved && t.canSave && t.url ? it('save', 'save', 'Скачать на устройство') : '') + (t.saved && t.url ? it('unsave', 'bin', 'Удалить скачанный файл') : '') + (t.saved && t.kind === 'file' && Sync.has(t) ? it('unsave', 'far', 'Убрать только с этого устройства') : '') + (['file', 'link'].includes(t.kind) ? it('edit', 'edit', 'Изменить название') : '') +
      (pl ? (n > 0 ? it('up', 'prev', 'Выше в плейлисте') : '') + (n < pl.items.length - 1 ? it('dn', 'next', 'Ниже в плейлисте') : '') + it('out', 'bin', 'Убрать из плейлиста') : '') + (/^https?:/.test(t.page || '') ? `<a class="it" style="color:inherit;text-decoration:none" href="${esc(t.page)}" target="_blank" rel="noopener">${ic('link')}Страница источника</a>` : '') + (t.inLib ? it('del', 'bin', t.kind === 'file' ? 'Удалить из плеера' : 'Убрать из медиатеки') : ''));
    d.onclick = async e => {
      if (e.target === d) return d.close(); const k = e.target.closest('[data-act]')?.dataset.act; if (!k) return; d.onclick = null; d.close();
      if (k === 'like') { toast(await Lib.like(t) ? 'Добавлено в любимое' : 'Убрано из любимого'); }
      if (k === 'list') return this.choose([t]); if (k === 'apps') return this.apps(t); if (k === 'link') return ACT.offFile({ dataset: { k: t.id } }); if (k === 'unlink') { delete Off.links[t.id]; await DB.put('kv', Off.links, 'links'); toast('Файл отвязан, сам он остался в медиатеке'); } if (k === 'who') return ACT.artistBy({ dataset: { k: t.artist } });
      if (k === 'next') { P.addNext(t); toast('Сыграет следующим'); } if (k === 'last') { P.addLast(t); toast('Добавлено в очередь'); } if (k === 'drop') P.dropAt(n);
      if (k === 'keep') { t.inLib = true; await Lib.keep(t); toast('Добавлено в медиатеку'); }
      if (k === 'save') return this.save([t]); if (k === 'unsave') { await Lib.undownload(t); toast(t.kind === 'file' ? 'Место освобождено. Включи песню, и она скопируется снова' : 'Файл удалён, трек остался в медиатеке'); }
      if (k === 'up' || k === 'dn') { const a = pl.items, at = a.indexOf(t.id), to = at + (k === 'up' ? -1 : 1); [a[at], a[to]] = [a[to], a[at]]; await Lib.putList(pl); }
      if (k === 'out') { pl.items = pl.items.filter(x => x !== t.id); await Lib.putList(pl); }
      if (k === 'edit') return this.edit(t);
      if (k === 'del' && (t.kind !== 'file' || await this.confirm('Удалить из плеера?', `«${t.title}» исчезнет из медиатеки и плейлистов${Sync.key ? ' на всех связанных устройствах' : ''}. Исходный файл останется.`, 'Удалить'))) { await Lib.remove(t); toast('Удалено'); }
      this.sync(); this.refresh();
    };
  },
  edit(t) { const d = this.sheet(`<form method="dialog"><h3>Изменить название</h3>${[['title', 'Название'], ['artist', 'Артист'], ['album', 'Альбом']].map(([k, n]) => `<label>${n}<input type="text" id="ed-${k}" value="${esc(t[k])}"></label>`).join('')}<div class="row"><button class="btn" value="ok">Сохранить</button><button class="btn alt" value="">Отмена</button></div></form>`); d.returnValue = ''; d.addEventListener('close', async () => { if (d.returnValue !== 'ok') return; for (const k of ['title', 'artist', 'album']) t[k] = $('#ed-' + k, d).value.trim(); t.title ||= 'Без названия'; t.et = Date.now(); await Lib.keep(t); this.sync(); this.refresh(); }, { once: true }); },
  choose(tracks) {
    const d = this.sheet(`<h3>В какой плейлист?</h3><button class="it" data-p="+">${ic('plus')}Новый плейлист</button>` + Lib.lists.map(p => `<button class="it" data-p="${esc(p.id)}">${ic('list')}${esc(p.name)}</button>`).join(''));
    d.onclick = async e => { if (e.target === d) return d.close(); const k = e.target.closest('[data-p]')?.dataset.p; if (!k) return; d.onclick = null; d.close(); let p = Lib.lists.find(x => x.id === k); if (k === '+') { const n = await this.ask('Название плейлиста', '', 'Создать'); if (!n) return; p = await Lib.addList(n); } const c = await Lib.toList(p, tracks); toast(c ? `Добавлено в «${p.name}»` : `Уже есть в «${p.name}»`); this.refresh(); };
  },
  async save(tracks) {
    const a = tracks.filter(t => !t.saved && t.canSave); if (!a.length) return toast('Скачивать нечего'); navigator.storage?.persist?.().catch(() => {}); let ok = 0, last = 0;
    for (const [i, t] of a.entries()) try { const pre = a.length > 1 ? `${i + 1} из ${a.length}: ` : ''; toast(`${pre}скачиваю «${t.title}»`); await Lib.download(t, p => { const now = Date.now(); if (now - last > 500) { last = now; toast(`${pre}«${t.title}», ${Math.round(p * 100)}%`); } }); ok++; } catch (e) { console.warn(e); if (/quota/i.test(e.name + e.message)) { toast('На устройстве кончилось место'); break; } }
    toast(ok === a.length ? a.length > 1 ? `Скачано: ${tr(ok)}` : 'Скачано, играет без интернета' : ok ? `Скачано ${ok} из ${a.length}, остальное сервер не отдал` : 'Сервер не разрешает скачать этот файл. Слушать онлайн можно'); this.sync(); this.refresh();
  },
  async files(fs) {
    if (!fs?.length) return; const was = Off.lack().length, r = await Lib.addFiles(fs, (i, n) => toast(`Добавляю ${i} из ${n}`)), pair = was - Off.lack().length;
    toast(r.full ? `Место кончилось, добавлено: ${tr(r.added)}` : r.added ? `Добавлено: ${tr(r.added)}${r.bad ? `, пропущено файлов: ${r.bad}` : ''}${pair > 0 ? `. Подошли к твоим песням: ${pair}` : ''}` : r.same ? 'Эти файлы уже в медиатеке' : 'Здесь нет аудиофайлов'); if (this.view === 'lib' || this.page?.type === 'off') this.draw(); else this.go('lib'); this.sync();
  },
};

/* ── события ── */
const ACT = {
  back: () => history.length > 1 ? history.back() : UI.go(UI.page?.from || 'lib'), tofind: () => UI.go('find'), toset: () => UI.go('set'), redraw: () => UI.draw(), again: () => UI.search(), more: () => { UI.max += 300; UI.list ? UI.list() : UI.refresh(); },
  files: () => $('#pick').click(), demo: async b => { b.disabled = true; toast('Сочиняю демо-треки'); const a = await makeDemos(); P.playList(a); UI.draw(); toast('Готово: три демо-трека в медиатеке'); },
  add() {
    const d = UI.sheet(`<h3>Добавить музыку</h3><button class="it" data-a="files">${ic('plus')}Файлы с устройства</button>${IOS ? '' : `<button class="it" data-a="dir">${ic('dir')}Папку целиком</button>`}${PREVIEW ? '' : `<button class="it" data-a="url">${ic('link')}Ссылку на аудио или радиопоток</button>`}`);
    d.onclick = async e => { if (e.target === d) return d.close(); const k = e.target.closest('[data-a]')?.dataset.a; if (!k) return; d.onclick = null; if (k === 'files') $('#pick').click(); if (k === 'dir') $('#pickDir').click(); d.close(); if (k !== 'url') return; const u = await UI.ask('Ссылка на аудио', '', 'Добавить', 'url', 'Прямой адрес файла или потока, который начинается с https'); if (!u) return; if (!/^https:\/\//.test(u)) return toast('Нужен адрес, который начинается с https'); const t = Lib.note({ id: 'url:' + u, kind: 'link', title: Tags.fromName(decodeURIComponent(new URL(u).pathname.split('/').pop() || '') || new URL(u).hostname).title, artist: new URL(u).hostname, album: '', duration: 0, url: u, canSave: true }); t.inLib = true; await Lib.keep(t); UI.refresh(); P.playList([t]); };
  },
  hitsNew: () => { const H = UI.hit; H.radio = H.fresh = null; if ($('#hR')) UI.hitRadio(); if ($('#hF')) UI.hitFresh(); if ($('#hC')) UI.hitChart(true); }, hitsAll: () => { UI.hit.all = true; UI.hitDraw(); },
  land: b => { UI.hit.cc = b.dataset.k; UI.hit.all = false; DB.put('kv', b.dataset.k, 'land').catch(() => {}); $$('[data-do=land]').forEach(x => x.setAttribute('aria-pressed', x === b)); UI.hitChart(); },
  hitRadio: b => { const t = UI.hit.radio[b.dataset.n]; P.cur?.id === t.id ? P.toggle() : P.playList(UI.hit.radio, +b.dataset.n); },
  hitPeek: b => { $('#dlg').close(); Ext.close(); P.peek(Lib.get(b.dataset.k)); }, hitClips: b => { $('#dlg').close(); UI.find.src = 'clips'; UI.find.q.clips = b.dataset.k; delete UI.find.res.clips; UI.go('find'); },
  look: () => UI.open({ type: 'look' }), lkPhoto: () => $('#pickImg').click(), lkLucky: async () => { ACT.undo ||= { ...Look.v }; await Look.set(Look.lucky()); Look.again(); toast('Не нравится? Нажми ещё раз или верни вид ниже'); },
  lkReset: async () => { await Look.set({ ...Look.base }); Look.again(); toast('Вид как в начале'); }, lkSave: async () => { const n = await UI.ask('Название вида', '', 'Сохранить'); if (!n) return; Look.saved = [...Look.saved, { name: n.slice(0, 30), v: { ...Look.v } }].slice(-12); await DB.put('kv', Look.saved, 'looks'); Look.again(); toast('Вид сохранён'); },
  artist: b => { $('#who')?.close(); const a = Who.mem.get(b.dataset.k); if (a && UI.page?.a !== a) UI.open({ type: 'artist', a }); }, whoOpen: () => Who.open(), whoAll: () => { UI.page.all = true; UI.draw(); },
  whoFav: async () => { const on = await Who.toggle(UI.page.a); UI.mine = null; toast(on ? 'Добавлено в свои артисты' : 'Убрано из своих артистов'); UI.refresh(); }, whoPlay: () => { if (!Yt.clips || UI.tracks[0]?.kind === 'yt') return P.playList(UI.tracks); toast('Ищу клипы'); Ext.run(UI.tracks); },
  ytClips: async b => { await Yt.setClips(!Yt.clips); b.setAttribute('aria-checked', Yt.clips); toast(Yt.clips ? 'Клипы включены' : 'Только музыка: аудиоверсии с обложкой'); },
  extPlay: b => Ext.start(Lib.get(b.dataset.k), Ext.saved()), extMenu: b => UI.extMenu(Lib.get(b.dataset.k)),
  extKeep: async b => { $('#dlg').close(); await Lib.keep(Lib.get(b.dataset.k)); toast('Сохранено на главной'); }, extDel: async b => { $('#dlg').close(); await Lib.remove(Lib.get(b.dataset.k)); UI.refresh(); toast('Убрано'); },
  extName: async b => { const t = Lib.get(b.dataset.k), n = await UI.ask('Название', t.title); if (n) { t.title = n; t.et = Date.now(); await Lib.keep(t); UI.refresh(); } },
  async extAdd() {
    const d = UI.sheet(`<form><h3>Ссылка из сервиса</h3><p class="note" id="exH">Скопируй ссылку через «Поделиться». Подойдёт и HTML-код плеера.</p><label>Ссылка<input type="text" id="exL" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://"></label><label>Название<input type="text" id="exNm" autocomplete="off" placeholder="Например, хиты из Яндекса"></label><div class="row"><button class="btn">Добавить</button><button type="button" class="btn alt" data-do="shut">Отмена</button></div></form>`); $('#exL').focus();
    $('form', d).onsubmit = async e => { e.preventDefault(); const l = $('#exL', d).value.trim(), x = Ext.parse(l); if (!x && /on\.soundcloud\.com/i.test(l)) return void ($('#exH', d).textContent = 'Это короткая ссылка. Открой её в браузере и скопируй полный адрес, он начинается с soundcloud.com.'); if (!x) return void ($('#exH', d).textContent = 'Не узнаю ссылку. Нужна ссылка на песню, альбом, клип или плейлист из Яндекс Музыки, VK Видео, Rutube, YouTube, Spotify или SoundCloud.');
      const t = Ext.track(x.src, { title: $('#exNm', d).value.trim(), link: /^https:\/\//.test(l) ? l : x.src }); if ($('#exNm', d).value.trim()) t.title = $('#exNm', d).value.trim(); const named = !!$('#exNm', d).value.trim(); await Lib.keep(t); d.close(); UI.refresh(); Ext.start(t, Ext.saved()); if (!named) ACT.scName([t]); };
  },
  async scName(l) { for (const t of l) { const x = await Ext.about(t); if (!x || !Lib.tracks.has(t.id)) continue; if (x.title && t.title === Ext.names.soundcloud) { t.title = x.title; t.et = Date.now(); } t.art ||= x.art; await Lib.keep(t); } UI.refresh(); Ext.draw(); },
  scAdd() {
    const d = UI.sheet(`<form><h3>Мой SoundCloud</h3><p class="note" id="scH">Напиши ник из адреса профиля: в soundcloud.com/nick это nick. Пароль не нужен, видны только открытые лайки и треки.</p><label>Ник или ссылка на профиль<input type="text" id="scN" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="row"><button class="btn">Подключить</button><button type="button" class="btn alt" data-do="shut">Отмена</button></div></form>`); $('#scN').focus();
    $('form', d).onsubmit = async e => { e.preventDefault(); const n = $('#scN', d).value.trim().replace(/^@/, '').replace(/^(https?:\/\/)?((www|m)\.)?soundcloud\.com\//i, '').split(/[/?#]/)[0].toLowerCase(); if (!/^[a-z0-9][\w-]{1,60}$/.test(n) || !Ext.parse('https://soundcloud.com/' + n)) return void ($('#scH', d).textContent = 'В нике только латинские буквы, цифры, дефис и подчёркивание. Скопируй его из адреса своего профиля.');
      const l = [['', 'Треки ' + n], ['/likes', 'Лайки ' + n]].map(([x, title]) => Ext.track(`https://soundcloud.com/${n}${x}`, { title })); for (const t of l) await Lib.keep(t); d.close(); UI.refresh(); Ext.start(l[1], Ext.saved()); toast('SoundCloud подключён: лайки и треки на главной'); };
  },
  hitFind: b => { $('#dlg').close(); UI.find.src = 'audius'; UI.find.q.audius = b.dataset.k; delete UI.find.res.audius; UI.go('find'); },
  sync: () => Sync.key ? UI.go('set') : UI.sheet(`<h3>Связать компьютер и телефон</h3><p class="note">Плейлисты, лайки и песни станут общими. На одном устройстве покажи код, на другом введи его.</p><div class="row"><button class="btn" data-do="pairShow">Показать код</button><button class="btn alt" data-do="pairEnter">Ввести код</button></div>`),
  pairShow() {
    const h = Sync.host(name => { if ($('.code')) $('#dlg').close(); toast(name ? `Связано: ${name}` : 'Код устарел, покажи новый'); UI.refresh(); UI.linkUI(); });
    const d = UI.sheet(`<h3>Код для второго устройства</h3><div class="code">${h.code.match(/.../g).join('-')}</div><p class="note">Открой RIMMA на втором устройстве и выбери «Ввести код». Это окно не закрывай: код работает 10 минут и только пока оно открыто.</p><button class="btn alt" data-do="shut">Отмена</button>`); d.addEventListener('close', () => h.end(), { once: true });
  },
  pairEnter() {
    const d = UI.sheet(`<form><h3>Код с другого устройства</h3><p class="note" id="codeN">Девять знаков, дефисы ставить необязательно.</p><input type="text" id="codeV" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="14" aria-label="Код" placeholder="ABC-DEF-GHJ"><div class="row" style="margin-top:14px"><button class="btn">Связать</button><button type="button" class="btn alt" data-do="shut">Отмена</button></div></form>`); $('#codeV').focus();
    $('form', d).onsubmit = async e => {
      e.preventDefault(); const c = Sync.tidy($('#codeV', d).value), b = $('.btn', d), n = $('#codeN', d); if (c.length !== 9) return void (n.textContent = `В коде 9 знаков, сейчас ${c.length}.`);
      b.disabled = true; n.textContent = 'Ищу устройство. Обычно это занимает до минуты.';
      try { const name = await Sync.guest(c); d.close(); toast(`Связано: ${name}`); UI.refresh(); UI.linkUI(); } catch (x) { console.warn(x); b.disabled = false; n.textContent = 'Не нашлось. Проверь код, окно с кодом должно быть открыто, а оба устройства в одной сети Wi-Fi.'; }
    };
  },
  shut: () => $('#dlg').close(), syncNow: () => { toast(Sync.peers.size ? 'Сверяю устройства' : 'Ищу устройство'); Sync.now(); }, syncCopy: async () => { Sync.copy = !Sync.copy; await Sync.store(); UI.linkUI(); Sync.pump(); },
  async syncOff() { if (await UI.confirm('Отвязать устройство?', 'Музыка и плейлисты останутся на обоих, но перестанут обновляться вместе.', 'Отвязать')) { await Sync.forget(); UI.refresh(); } },
  artistBy: b => { $('#dlg').close(); const a = Who.card({ name: b.dataset.k }); if (UI.page?.a !== a) UI.open({ type: 'artist', a }); },
  albNew: b => UI.open({ type: 'album', album: UI.hit.albums[b.dataset.n] }), albArt: b => UI.open({ type: 'album', album: UI.page.albums[b.dataset.n] }),
  mix: b => UI.open({ type: 'mix', m: UI.mix[b.dataset.n] }), mixNew: () => UI.hitMixes(true), mixAgain: () => { UI.page.tracks = null; UI.page.again = true; UI.draw(); },
  mixKeep: async () => { const m = UI.page.m, p = await Lib.addList(`${m.title}, ${new Date().toLocaleDateString('ru', { day: 'numeric', month: 'long' })}`); await Lib.toList(p, UI.page.tracks.map(t => t.kind === 'hit' ? Lib.note(song({ ...t, duration: 0 })) : t)); toast(`Сохранено в плейлисты: «${p.name}»`); },
  bgMode: async b => { await Bg.set(b.dataset.k); $$('[data-do=bgMode]').forEach(x => x.setAttribute('aria-pressed', x === b)); }, spPick: () => $('#pickSp').click(),
  filter: b => { UI.lib.f = b.dataset.k; UI.max = 200; UI.draw(); }, src: b => { UI.find.src = b.dataset.k; DB.put('kv', b.dataset.k, 'src').catch(() => {}); UI.draw(); },
  tag: b => { const s = UI.find.src; UI.find.q[s] = UI.find.q[s] === b.dataset.k ? '' : b.dataset.k; delete UI.find.res[s]; UI.draw(); },
  playall: () => P.playList(UI.tracks), mixall: () => { P.shuffle = true; P.playList(UI.tracks, Math.floor(Math.random() * UI.tracks.length)); }, saveall: () => UI.save(UI.tracks), albumlist: () => UI.choose(UI.tracks),
  album: b => UI.open({ type: 'album', album: UI.find.res[UI.find.src].albums[b.dataset.n] }), list: b => UI.open({ type: 'list', id: b.dataset.k }),
  async newlist() { const n = await UI.ask('Название плейлиста', '', 'Создать'); if (n) { const p = await Lib.addList(n); UI.open({ type: 'list', id: p.id }); } },
  async rename() { const p = Lib.lists.find(x => x.id === UI.page.id), n = await UI.ask('Название плейлиста', p.name); if (n) { p.name = n; await Lib.putList(p); UI.refresh(); } },
  async dellist() { const p = Lib.lists.find(x => x.id === UI.page.id); if (await UI.confirm('Удалить плейлист?', `«${p.name}» удалится, треки останутся в медиатеке.`, 'Удалить')) { await Lib.delList(p); UI.go('lists'); } },
  preset: b => Eq.use(b.dataset.k), eqKeep: () => Eq.keep(), eqDel: () => Eq.del(),
  wave: () => Wave.start(), waveSet: b => Wave.set({ [b.dataset.f]: b.dataset.k }),
  off: () => UI.open({ type: 'off' }), offN: b => { Off.n = +b.dataset.k; UI.refresh(); }, offFill: () => Off.fill(Off.n), offStop: () => { if (Off.job) Off.job.stop = true; toast('Остановлю после этой песни'); }, offAll: () => { UI.page.all = true; UI.refresh(); },
  offDrop: async () => { const n = Off.stash().length; if (await UI.confirm('Удалить запас?', `С устройства исчезнут скачанные песни: ${n}. Твои файлы и лайкнутое останутся.`, 'Удалить')) { await Off.drop(); toast('Запас удалён'); } },
  offAuto: async b => { Off.auto = !Off.auto; b.setAttribute('aria-checked', Off.auto); await DB.put('kv', Off.auto, 'off-auto'); }, offFile: b => { ACT.forSong = Lib.get(b.dataset.k); $('#pickOne').click(); },
  offBuy: b => { const t = Lib.get(b.dataset.k), q = encodeURIComponent(`${t.artist} ${t.title}`), go = (u, n) => `<a class="it" style="color:inherit;text-decoration:none" href="${esc(u)}" target="_blank" rel="noopener">${ic('link')}${n}</a>`; UI.sheet(`<h3>${esc(t.title)}</h3><p class="note">Купи файл или возьми у артиста, а потом добавь его в RIMMA.</p>${go('https://bandcamp.com/search?q=' + q, 'Поискать на Bandcamp')}${/music\.apple\.com/.test(t.page || '') ? go(t.page, 'Страница в Apple Music и iTunes') : ''}<button class="it" data-do="offFile" data-k="${esc(t.id)}">${ic('save')}Выбрать файл</button>`); },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Lib.export()], { type: 'application/json' })); a.download = 'rimma.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, import: () => $('#pickJson').click(),
  menu: b => { const r = b.closest('.tr'), n = +r.dataset.n, t = r.dataset.src === 'q' ? P.queue[n] : Lib.get(r.dataset.id); if (t) UI.menu(t, r.dataset.src, n); },
};
document.addEventListener('click', e => {
  if (e.target.closest('a[data-app]')) P.pause();   // ушёл слушать в другое приложение: своё не включаем
  const b = e.target.closest('[data-do]'); if (b) return ACT[b.dataset.do]?.(b);
  const g = e.target.closest('.tr .go'); if (g) { const r = g.parentNode, n = +r.dataset.n; if (r.dataset.src === 'q') return P.jump(n); return (P.cur?.id === r.dataset.id || P.cur?.hit === r.dataset.id) && !(P.cur.kind === 'hit' && Yt.ok && !Yt.clips && !Yt.got.has(P.cur.id)) ? P.toggle() : r.dataset.src === 'hit' ? UI.full(Lib.get(r.dataset.id)) : P.playList(UI.tracks, n); }
  const v = e.target.closest('nav [data-v]'); if (v) return UI.go(v.dataset.v); const t = e.target.closest('.seg button'); if (t) UI.pane(t.dataset.pane);
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'findF') { e.preventDefault(); const s = UI.find.src; UI.find.q[s] = $('#findQ').value.trim(); delete UI.find.res[s]; document.activeElement.blur(); UI.draw(); }
  if (e.target.id === 'ytF') { e.preventDefault(); const k = $('#ytKey').value.trim(), n = $('#ytN'); await DB.put('kv', k, 'youtube'); Yt.has = !!k; Yt.known = {}; await DB.del('kv', 'songs').catch(() => {}); Who.songsOf.clear(); Ext.ytOff = false; Ext.dead = false; Ext.known = {}; await DB.del('kv', 'clips').catch(() => {}); for (const t of Lib.seen.values()) delete t.clip; Yt.got.clear(); for (const x of Alb.sets.values()) delete x.job;   // прежние находки с другого сервиса забываем
    delete UI.find.res.clips; if (!k) return void (n.textContent = 'Ключ удалён, песни из чарта будут играть отрывками.'); n.textContent = 'Проверяю ключ'; const bad = await Ext.checkKey(k); if (n.isConnected) n.textContent = bad ? `Ключ сохранён, но не работает: ${bad}.` : 'Ключ работает. Песни теперь играют целиком.'; }
  if (e.target.id === 'keyF') { e.preventDefault(); await DB.put('kv', $('#jamKey').value.trim(), 'jamendo'); delete UI.find.res.jamendo; toast('Ключ сохранён, Jamendo доступен в поиске'); }
});
document.addEventListener('input', e => { if (e.target.id === 'libQ') { UI.lib.q = e.target.value; UI.max = 200; UI.list(); } if (e.target.id === 'libS') { UI.lib.s = e.target.value; UI.list(); } });
$('#play').onclick = $('#miniPlay').onclick = $('#ydP').onclick = () => P.toggle(); $('#next').onclick = $('#miniNext').onclick = $('#ydN').onclick = () => P.next(); $('#prev').onclick = () => P.prev();
$('#shuf').onclick = () => { P.setShuffle(!P.shuffle); toast(P.shuffle ? 'Вперемешку' : 'По порядку'); }; $('#rep').onclick = () => { P.repeat = { off: 'all', all: 'one', one: 'off' }[P.repeat]; P.store(); UI.sync(); toast({ off: 'Повтор выключен', all: 'Повторяю весь список', one: 'Повторяю этот трек' }[P.repeat]); };
$('#rate').onclick = () => { const r = [1, 1.25, 1.5, 2, .75]; P.setRate(r[(r.indexOf(P.rate) + 1) % r.length]); };
$('#seek').oninput = e => { UI.seeking = true; e.target.style.setProperty('--v', e.target.value / 10 + '%'); $('#tC').textContent = fmt(e.target.value / 1000 * P.dur()); }; $('#seek').onchange = e => { UI.seeking = false; P.seek(e.target.value / 1000 * P.dur()); };
$('#vol').oninput = e => { P.setVol(e.target.value / 100); e.target.style.setProperty('--v', e.target.value + '%'); }; $('#fx').onclick = () => P.setFx(!P.fx); $('#mono').onclick = () => P.setMono(!P.mono);
$('#nLike').onclick = async () => { toast(await Lib.like(P.cur) ? 'Добавлено в любимое' : 'Убрано из любимого'); UI.sync(); UI.refresh(); }; $('#nMore').onclick = () => UI.menu(P.cur, 'q', P.i);
$('#miniOpen').onclick = $('#ydO').onclick = () => { $('#deck').classList.add('open'); Disc.fit(); Yt.show(); $('#deckClose').focus(); }; $('#deckClose').onclick = () => { $('#deck').classList.remove('open'); Yt.show(); (document.body.classList.contains('yt') ? $('#ydO') : $('#miniOpen')).focus(); };
$('#sleep').onclick = () => { const d = UI.sheet(`<h3>Остановить музыку</h3>${[15, 30, 45, 60].map(m => `<button class="it" data-m="${m}">Через ${m} минут</button>`).join('')}<button class="it" data-m="end">Когда закончится трек</button>${P.sleepAt || P.sleepEnd ? '<button class="it" data-m="0">Выключить таймер</button>' : ''}`); d.onclick = e => { if (e.target === d) return d.close(); const m = e.target.closest('[data-m]')?.dataset.m; if (m === undefined) return; P.sleepEnd = m === 'end'; P.sleepAt = +m ? Date.now() + m * 60000 : 0; d.onclick = null; d.close(); UI.sync(); }; };
for (const i of ['pick', 'pickDir']) $('#' + i).onchange = e => { const f = [...e.target.files]; e.target.value = ''; UI.files(f); };
$('#pickImg').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { await Look.wall(f); if (UI.page?.type === 'look') Look.again(); } catch (x) { console.warn(x); toast('Это фото не открылось, попробуй JPEG или PNG'); } };
$('#pickOne').onchange = e => { const f = e.target.files[0], t = ACT.forSong; e.target.value = ''; if ($('#dlg').open) $('#dlg').close(); if (f && t) Off.link(t, f); };
$('#pickSp').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) Spot.open(f); };
$('#pickJson').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) try { await Lib.import(await f.text()); toast('Плейлисты и лайки загружены'); UI.go('lists'); } catch (x) { console.warn(x); toast('Файл не подошёл. Нужен rimma.json, сохранённый в настройках'); } };
document.addEventListener('keydown', e => {
  if (e.target.matches?.('input:not([type=range]),select,textarea') || $('#dlg').open || e.ctrlKey || e.metaKey || e.altKey) return; const c = e.code;
  if (c === 'Escape') $('#deck').classList.remove('open'); if (!P.cur) return; if (c === 'Space' && !e.target.closest?.('button,a')) { e.preventDefault(); P.toggle(); }
  if ((c === 'ArrowLeft' || c === 'ArrowRight') && !e.target.matches?.('input')) P.seek(P.time() + (c === 'ArrowLeft' ? -10 : 10)); if (c === 'KeyN') P.next(); if (c === 'KeyP') P.prev(); if (c === 'KeyL' && P.cur.kind !== 'hit') $('#nLike').click();
});
let dragN = 0; const hasF = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragenter', e => { if (hasF(e)) { dragN++; $('#drop').hidden = false; } }); addEventListener('dragleave', e => { if (hasF(e) && --dragN <= 0) { dragN = 0; $('#drop').hidden = true; } }); addEventListener('dragover', e => { if (hasF(e)) e.preventDefault(); }); addEventListener('drop', e => { if (!hasF(e)) return; e.preventDefault(); dragN = 0; $('#drop').hidden = true; UI.files([...e.dataTransfer.files]); });
document.addEventListener('error', e => { if (e.target.matches?.('.art img')) e.target.remove(); }, true);
addEventListener('hashchange', () => UI.route()); for (const n of ['online', 'offline']) addEventListener(n, () => { toast(n === 'online' ? 'Интернет вернулся' : 'Нет интернета: играют скачанные треки'); UI.refresh(); });

(async () => {
  P.on = { change: () => UI.sync(), tick: () => UI.tick(), say: toast }; P.init(); await Lib.load(); await Off.init(); await Wave.init(); await Eq.init(); UI.buildEq(); await Plays.load(); await Look.load(); await P.restore(); const s = await DB.get('kv', 'src').catch(() => 0); if (Sources[s]) UI.find.src = s; const cc = await DB.get('kv', 'land').catch(() => 0); if (Hits.lands[cc]) UI.hit.cc = cc;
  Ext.init(); await Yt.init(); await Bg.init(); Sync.on = () => UI.linkUI(); Disc.init(); UI.route(); UI.sync(); document.fonts?.ready.then(() => { Disc.dirty = true; });
  Sync.init(); if (!Who.chosen().length && !await DB.get('kv', 'who').catch(() => 1)) Who.open();
  if (!PREVIEW && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(e => console.warn(e));
})();
