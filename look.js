'use strict';
// Оформление: всё, что можно поменять во внешнем виде. Один объект Look.v, apply() раскладывает его в CSS-переменные.

const Look = {
  base: { style: 'matte', mode: 'auto', pal: 'rimma', deck: '#ff93a8', act: '#1f3bd6', label: '#2442e0', bg: 'plain', dim: 30, soft: 60, move: false, dens: 55, blur: 14, lens: true, vinyl: 'black', vcol: '#3a1d5c', groove: 100, name: 'RIMMA', head: 'dela', size: 100, round: 100, tabs: true, start: 'auto', order: ['wave', 'mixes', 'mine', 'albums', 'off', 'chart', 'ext', 'radio', 'fresh'], hide: [], mt: 0 },
  // корпус днём и ночью, акцент днём и ночью, яблоко пластинки
  pals: {
    rimma: ['Малина', '#ff93a8', '#671a38', '#1f3bd6', '#ff9db1', '#2442e0'], sea: ['Море', '#86d3e0', '#0d4555', '#0b5a70', '#8fe0ef', '#e85f2c'], tangerine: ['Мандарин', '#ffb26b', '#67330b', '#9c3600', '#ffc592', '#17386b'], mint: ['Мята', '#a0dfc2', '#124a3a', '#0b6447', '#a8ecd0', '#a02c6d'],
    lilac: ['Сирень', '#cbb8ff', '#3b2a6b', '#5527c9', '#d6c6ff', '#d84a2f'], lemon: ['Лимон', '#ffe16b', '#574600', '#5e4a00', '#ffe893', '#1f3bd6'], cherry: ['Вишня', '#e2506b', '#5c0c20', '#a1122f', '#ff97a8', '#123c3a'], graphite: ['Графит', '#d3d5db', '#2b2d34', '#16181d', '#eceef3', '#d22f27'],
  },
  parts: { wave: 'Волна', mixes: 'Собрано для тебя', mine: 'Твои артисты', albums: 'Альбомы твоих артистов', off: 'Без интернета', chart: 'Чарт iTunes', ext: 'Из других сервисов', radio: 'Хит-радио', fresh: 'Новые имена' },
  heads: { dela: ['Плотный', 'Dela,Golos,sans-serif', 400], golos: ['Спокойный', 'Golos,system-ui,sans-serif', 800], round: ['Круглый', 'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold",Golos,sans-serif', 700], serif: ['С засечками', 'ui-serif,Georgia,"Times New Roman",serif', 700] },
  saved: [], cover: '',

  /* ── цвета ── */
  rgb: h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
  hex: a => '#' + a.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join(''),
  mix(a, b, t) { const x = this.rgb(a), y = this.rgb(b); return this.hex(x.map((v, i) => v + (y[i] - v) * t)); },
  lum(h) { const [r, g, b] = this.rgb(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; },
  ratio(a, b) { const x = this.lum(a), y = this.lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); },
  ink(bg) { const d = this.mix(bg, '#120a0f', .93), l = this.mix(bg, '#ffffff', .9); const x = this.ratio(d, bg) >= this.ratio(l, bg) ? d : l; return this.ratio(x, bg) >= 4.5 ? x : this.ratio('#000000', bg) >= this.ratio('#ffffff', bg) ? '#000000' : '#ffffff'; },
  // Подтягиваем цвет к чёрному или белому, пока текст не станет читаться: плохо видных сочетаний выбрать нельзя
  fit(c, bg, need = 4.5) { const to = this.lum(bg) > .4 ? '#000000' : '#ffffff'; for (let t = 0; t <= 1; t += .06) { const x = this.mix(c, to, t); if (this.ratio(x, bg) >= need) return x; } return to; },
  colors() {
    const v = this.v; let dl, dd, al, ad, lab;
    if (v.pal === 'own') [dl, dd, al, ad, lab] = [v.deck, v.deck, v.act, v.act, v.label];
    else if (v.pal === 'cover' && this.cover) { const c = this.cover, hi = this.lum(c); dl = hi < .25 ? this.mix(c, '#ffffff', .42) : c; dd = hi > .06 ? this.mix(c, '#0b080a', .62) : c; al = c; ad = this.mix(c, '#ffffff', .5); lab = c; }
    else [, dl, dd, al, ad, lab] = this.pals[v.pal] || this.pals.rimma;
    const own = v.pal === 'rimma' || v.pal === 'cover' && !this.cover, bl = '#ffffff', bd = own ? '#190c13' : this.mix(dd, '#0b090b', .8);
    return { dl, dd, lab, bl, bd, al: this.fit(al, bl), ad: this.fit(ad, bd), own };
  },

  /* ── применение ── */
  apply() {
    const v = this.v, c = this.colors(), r = document.documentElement, m = (a, b, t) => this.mix(a, b, t), ld = (a, b) => `light-dark(${a},${b})`, css = { '--deck': ld(c.dl, c.dd), '--deck2': ld(m(c.dl, '#000000', .09), m(c.dd, '#000000', .2)), '--deckink': ld(this.ink(c.dl), this.ink(c.dd)), '--act': ld(c.al, c.ad), '--onact': ld(this.ink(c.al), this.ink(c.ad)), '--label': c.lab };
    if (!c.own) Object.assign(css, { '--bg': ld(c.bl, c.bd), '--ink': ld(m(c.dl, '#120b0f', .93), m(c.dd, '#ffffff', .92)), '--mute': ld(this.fit(m(c.dl, '#3a3036', .75), c.bl, 5), this.fit(m(c.dd, '#ffffff', .6), c.bd, 5)), '--line': ld(m(c.dl, '#ffffff', .68), m(c.dd, '#15101a', .4)), '--soft': ld(m(c.dl, '#ffffff', .8), m(c.dd, '#0e0a0c', .58)) });
    if (c.own) for (const k of ['--deck', '--deck2', '--deckink', '--act', '--onact', '--label']) delete css[k];
    // Сквозь стекло виден фон, поэтому цвет текста считаем по тому, что получится на глаз
    if (v.style === 'glass') { const g = v.dens / 100, see = (k, a) => this.ink(m(k ? c.bd : c.bl, k ? c.dd : c.dl, a)); css['--mink'] = ld(see(0, Math.min(1, g + .15)), see(1, Math.min(1, g + .15))); css['--deckink'] = ld(see(0, .38 + g * .5), see(1, .38 + g * .5)); }
    const h = this.heads[v.head]; Object.assign(css, { '--hf': h[1], '--hw': h[2], '--r': v.round / 100, '--zoom': v.size / 100, '--dim': v.dim / 100, '--ga': v.dens + '%', '--gb': v.blur + 'px', 'color-scheme': v.mode === 'auto' ? '' : v.mode });
    const text = Object.entries(css).filter(x => x[1] !== '').map(x => x.join(':')).join(';'), bg = v.bg === 'photo' && !this.photo ? 'glow' : v.bg, cls = [v.style === 'glass' && 'glass', (v.style === 'glass' || bg !== 'plain') && 'over', 'bg-' + bg, v.move && 'move', !v.tabs && 'nolab'].filter(Boolean).join(' ');
    r.style.cssText = text; r.className = cls; try { localStorage.rimmaLook = JSON.stringify([text, cls]); } catch { /* без быстрой загрузки */ }
    const V = { black: '#17131a', smoke: '#4a4652', white: '#efecea', deck: '', own: v.vcol }, vin = v.vinyl === 'deck' ? this.dark() ? c.dd : c.dl : V[v.vinyl] || V.black, lab = c.own ? '#2442e0' : c.lab, two = c.own ? '#ff93a8' : m(c.dl, '#ffffff', .15);
    Disc.col = { vinyl: vin, line: this.lum(vin) > .35 ? '0,0,0' : '255,255,255', done: this.rgb(this.fit(c.own ? '#ff93a8' : c.dl, vin, 3)).join(), lab, two, k: v.groove / 100 };
    for (const t of $$('meta[name=theme-color]')) t.content = this.dark() ? c.dd : c.dl;
    this.word(); this.paint(); Disc.fit(); this.pill(); this.lens();
  },
  dark() { return this.v.mode === 'dark' || this.v.mode !== 'light' && (document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches); },

  // Надпись на корпусе: родной логотип или любое слово, набранное такими же «дорожками»
  word() {
    const s = $('#rimma'); this.logo ||= s.innerHTML; const n = this.v.name.trim() || 'RIMMA'; if (this.drawn === n) return; this.drawn = n;
    if (n.toUpperCase() === 'RIMMA') { s.innerHTML = this.logo; s.setAttribute('viewBox', '0 0 246 46'); document.documentElement.style.setProperty('--wa', 246 / 46); }
    else { const g = (w, c) => `<text x="7" y="39" font-family="Dela,Golos,sans-serif" font-size="40" fill="${c}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round">${esc(n)}</text>`; s.innerHTML = g(9, 'currentColor') + g(5.6, 'var(--wm)') + g(2.4, 'currentColor') + `<text x="7" y="39" font-family="Dela,Golos,sans-serif" font-size="40" fill="var(--wm)">${esc(n)}</text>`; const c = document.createElement('canvas').getContext('2d'), fit = () => { c.font = '40px Dela,Golos,sans-serif'; const w = c.measureText(n).width + 14; s.setAttribute('viewBox', `0 0 ${w} 50`); this.wa = w / 50; document.documentElement.style.setProperty('--wa', this.wa); }; fit(); document.fonts?.load('40px Dela', n).then(fit).catch(() => {}); }
    $$('.wm').forEach(x => x.setAttribute('aria-label', n));
  },

  /* ── фон ── */
  // Картинку размываем, рисуя её крошечной: так не тратится батарея на тяжёлый фильтр
  async paint() {
    const v = this.v, cv = $('#bgc'), kind = document.documentElement.className.match(/bg-(\w+)/)?.[1]; cv.hidden = !['cover', 'photo'].includes(kind); if (cv.hidden) return; const job = this.job = (this.job || 0) + 1;
    const src = kind === 'photo' ? this.photo : await Lib.art(P.cur); if (job !== this.job) return; if (!src) { cv.hidden = true; return; }
    const im = new Image(); im.onload = () => { if (job !== this.job) return; const W = innerWidth, H = innerHeight, q = kind === 'cover' ? 10 + (100 - v.soft) * .9 : v.soft < 4 ? Math.max(W, H) * Math.min(2, devicePixelRatio || 1) : 14 + 900 * ((100 - v.soft) / 100) ** 2.4, k = q / Math.max(W, H); cv.width = Math.max(2, W * k); cv.height = Math.max(2, H * k); const s = Math.max(cv.width / im.width, cv.height / im.height), g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, (cv.width - im.width * s) / 2, (cv.height - im.height * s) / 2, im.width * s, im.height * s); }; im.src = src;
  },
  // Главный цвет обложки: самый насыщенный из частых
  async track(t) {
    this.paint(); if (this.v.pal !== 'cover') return; const u = await Lib.art(t); if (!u || P.cur !== t) return; const im = new Image(); if (!u.startsWith('blob:')) im.crossOrigin = 'anonymous';
    im.onload = () => { if (P.cur !== t) return; try { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.canvas.width = c.canvas.height = 24; c.drawImage(im, 0, 0, 24, 24); const d = c.getImageData(0, 0, 24, 24).data, n = new Map(); for (let i = 0; i < d.length; i += 4) { const p = [d[i], d[i + 1], d[i + 2]], hi = Math.max(...p), sat = hi ? (hi - Math.min(...p)) / hi : 0, k = p.map(x => x >> 5).join(), o = n.get(k) || { w: 0, s: [0, 0, 0], n: 0 }; o.w += .15 + sat * (hi / 255); o.n++; p.forEach((x, j) => o.s[j] += x); n.set(k, o); } const b = [...n.values()].sort((a, z) => z.w - a.w)[0]; this.cover = this.hex(b.s.map(x => x / b.n)); this.apply(); } catch { /* сайт с обложкой не разрешил прочитать цвета */ } }; im.src = u;
  },

  /* ── жидкое стекло ── */
  // Капля под активной вкладкой перетекает от кнопки к кнопке
  pill() { const n = $('nav'), b = $('nav [aria-current]'); if (!n || !b) return; const a = n.getBoundingClientRect(), x = b.getBoundingClientRect(), z = n.offsetWidth ? a.width / n.offsetWidth : 1; n.style.setProperty('--nx', (x.left - a.left) / z + 'px'); n.style.setProperty('--nw', x.width / z + 'px'); },
  chromium: !!navigator.userAgentData?.brands?.some(b => /Chromium/.test(b.brand)),
  // Преломление по краям: карта смещений, где каждый пиксель у кромки тянет изображение к центру, как толстая линза. Умеет только Chromium.
  lens() {
    const on = this.v.style === 'glass' && this.v.lens && this.chromium, D = $('#lenses');
    for (const [id, el] of [['nav', $('nav')], ['mini', $('#mini')]]) {
      if (!on || !el.offsetWidth) { el.style.removeProperty('--lens'); continue; } const w = el.offsetWidth, h = el.offsetHeight, r = Math.min(parseFloat(getComputedStyle(el).borderRadius) || 0, h / 2), key = [w, h, r].join(); if (el.dataset.lens === key) { el.style.setProperty('--lens', `url(#lens-${id})`); continue; } el.dataset.lens = key;
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), B = Math.min(20, h * .36);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const px = x + .5 - w / 2, py = y + .5 - h / 2, qx = Math.abs(px) - w / 2 + r, qy = Math.abs(py) - h / 2 + r, ox = Math.max(qx, 0), oy = Math.max(qy, 0), l = Math.hypot(ox, oy), d = r - l - Math.min(Math.max(qx, qy), 0), nx = l ? ox / l : qx > qy ? 1 : 0, ny = l ? oy / l : qx > qy ? 0 : 1, t = Math.max(0, 1 - Math.max(d, 0) / B), f = (1 - Math.sqrt(1 - t * t)) * 127; im.data[i] = 128 - Math.sign(px) * nx * f; im.data[i + 1] = 128 - Math.sign(py) * ny * f; im.data[i + 2] = 128; im.data[i + 3] = 255; }
      g.putImageData(im, 0, 0); $('#lens-' + id)?.remove(); D.insertAdjacentHTML('beforeend', `<filter id="lens-${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="m" scale="64" xChannelSelector="R" yChannelSelector="G"/></filter>`); el.style.setProperty('--lens', `url(#lens-${id})`);
    }
  },

  /* ── хранение ── */
  clean(o) {   // значения приходят и с другого устройства, поэтому берём только то, что знаем
    const b = this.base, r = { ...b }, num = (k, lo, hi) => { const n = Math.round(+o[k]); if (n >= lo && n <= hi) r[k] = n; }, one = (k, l) => { if (l.includes(o[k])) r[k] = o[k]; }, hex = k => { if (/^#[0-9a-f]{6}$/i.test(o[k])) r[k] = o[k].toLowerCase(); }; if (!o || typeof o !== 'object') return r;
    one('style', ['matte', 'glass']); one('mode', ['auto', 'light', 'dark']); one('pal', [...Object.keys(this.pals), 'own', 'cover']); one('bg', ['plain', 'glow', 'cover', 'photo']); one('vinyl', ['black', 'smoke', 'white', 'deck', 'own']); one('head', Object.keys(this.heads)); one('start', ['auto', 'hits', 'lib', 'find', 'lists']);
    for (const k of ['deck', 'act', 'label', 'vcol']) hex(k); num('dim', 0, 85); num('soft', 0, 100); num('dens', 25, 95); num('blur', 0, 40); num('groove', 0, 200); num('size', 90, 125); num('round', 0, 160); for (const k of ['move', 'lens', 'tabs']) if (typeof o[k] === 'boolean') r[k] = o[k];
    if (typeof o.name === 'string') r.name = [...o.name].slice(0, 14).join(''); const all = Object.keys(this.parts), l = Array.isArray(o.order) ? o.order.filter(x => all.includes(x)) : []; if (l.length) { const i = Math.max(0, l.indexOf('mine')); if (!l.includes('albums')) l.splice(i + 1, 0, 'albums'); if (!l.includes('mixes')) l.splice(i, 0, 'mixes'); if (!l.includes('wave')) l.unshift('wave'); if (!l.includes('off')) l.splice(l.indexOf('albums') + 1, 0, 'off'); } r.order = [...new Set([...l, ...all])]; r.hide = Array.isArray(o.hide) ? all.filter(x => o.hide.includes(x)) : []; r.mt = +o.mt || 0; return r;
  },
  async set(x, quiet) { this.v = this.clean({ ...this.v, ...x, mt: Date.now() }); this.apply(); if (quiet) { clearTimeout(this.t); this.t = setTimeout(() => this.store(), 400); } else await this.store(); },
  async store() { await DB.put('kv', this.v, 'look').catch(() => {}); Sync.changed(); },
  async merge(o) { if (!o || !(+o.mt > this.v.mt)) return false; this.v = this.clean(o); this.apply(); await DB.put('kv', this.v, 'look').catch(() => {}); return true; },
  async load() {
    this.v = this.clean(await DB.get('kv', 'look').catch(() => null) || {}); this.saved = await DB.get('kv', 'looks').catch(() => null) || []; const b = await DB.get('arts', 'wall').catch(() => null); if (b) this.photo = URL.createObjectURL(b); this.apply();
    const again = () => { clearTimeout(this.rt); this.rt = setTimeout(() => { this.paint(); this.pill(); this.lens(); }, 120); }; addEventListener('resize', again); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => this.apply()); document.fonts?.ready.then(again);
    this.ro = new ResizeObserver(again); this.ro.observe($('nav')); this.ro.observe($('#mini'));
  },
  async wall(f) { const im = await createImageBitmap(f), k = Math.min(1, 1800 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); await DB.put('arts', b, 'wall'); if (this.photo) URL.revokeObjectURL(this.photo); this.photo = URL.createObjectURL(b); await this.set({ bg: 'photo', dim: Math.max(this.v.dim, 45) }); },
  lucky() { const any = l => l[Math.floor(Math.random() * l.length)], n = (a, b) => a + Math.round(Math.random() * (b - a)), h = Math.random() * 360, hsl = (h, s, l) => { const f = k => { k = (k + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return this.hex([f(0), f(8), f(4)]); }, own = Math.random() < .6; return { style: any(['glass', 'glass', 'matte']), pal: own ? 'own' : any(Object.keys(this.pals)), deck: hsl(h, .5 + Math.random() * .4, .45 + Math.random() * .3), act: hsl((h + any([150, 180, 210, 35])) % 360, .75, .42), label: hsl((h + 180) % 360, .7, .5), bg: any(['glow', 'glow', 'plain']), vinyl: any(['black', 'black', 'smoke', 'deck', 'own']), vcol: hsl((h + 40) % 360, .5, .25), head: any(Object.keys(this.heads)), round: n(20, 150), dens: n(40, 75), blur: n(6, 24) }; },

  /* ── экран настройки ── */
  page() {
    const v = this.v, seg = (k, o) => `<div class="chips wrap" role="group">${Object.entries(o).map(([x, n]) => `<button data-lk="${k}" data-v="${x}" aria-pressed="${v[k] === x}">${n}</button>`).join('')}</div>`, rng = (k, n, lo, hi, u = '%') => `<label class="rg"><span>${n}</span><output>${v[k]}${u}</output><input type="range" id="lk-${k}" data-rg="${k}" data-u="${u}" min="${lo}" max="${hi}" value="${v[k]}" style="--c:var(--act);--v:${(v[k] - lo) / (hi - lo) * 100}%"></label>`, sw = (k, n, d = '') => `<div class="line"><span><b>${n}</b>${d ? `<br><span class="mute">${d}</span>` : ''}</span><button class="sw" role="switch" data-sw="${k}" aria-checked="${v[k]}" aria-label="${n}"></button></div>`, col = (k, n) => `<label class="cl"><input type="color" id="lk-${k}" data-cl="${k}" value="${v[k]}"><span>${n}</span></label>`, glass = v.style === 'glass', box = (h, b) => `<section class="set"><h3>${h}</h3>${b}</section>`;
    return back + `<div class="head"><h1>Оформление</h1><div class="row"><button class="btn" data-do="lkLucky">Случайный вид</button></div></div><div class="look">` +
      box('Стиль', `<div class="pair">${[['matte', 'Матовый', 'Ровные цветные поля'], ['glass', 'Стекло', 'Прозрачные панели с бликами']].map(([k, n, d]) => `<button class="smp ${k}" data-lk="style" data-v="${k}" aria-pressed="${v.style === k}"><span class="pic"><i></i></span><b>${n}</b><small>${d}</small></button>`).join('')}</div>${seg('mode', { auto: 'Как в системе', light: 'Светлая', dark: 'Тёмная' })}${glass ? rng('dens', 'Плотность стекла', 25, 95) + rng('blur', 'Размытие за стеклом', 0, 40, ' px') + (this.chromium ? sw('lens', 'Преломление по краям') : '<p class="mute">Преломление по краям пока умеют Chrome и Edge на компьютере. Здесь стекло размывает и бликует.</p>') : ''}`) +
      box('Цвета', `<div class="sws">${Object.entries(this.pals).map(([k, p]) => `<button data-lk="pal" data-v="${k}" aria-pressed="${v.pal === k}"><i style="background:linear-gradient(115deg,light-dark(${p[1]},${p[2]}) 50%,light-dark(${p[3]},${p[4]}) 50% 76%,${p[5]} 76%)"></i>${p[0]}</button>`).join('')}<button data-lk="pal" data-v="cover" aria-pressed="${v.pal === 'cover'}"><i style="background:conic-gradient(#ff93a8,#ffe16b,#a0dfc2,#86d3e0,#cbb8ff,#ff93a8)"></i>Из обложки</button><button data-lk="pal" data-v="own" aria-pressed="${v.pal === 'own'}"><i style="background:linear-gradient(115deg,${v.deck} 50%,${v.act} 50% 76%,${v.label} 76%)"></i>Свои</button></div>${v.pal === 'own' ? `<div class="cls">${col('deck', 'Корпус')}${col('act', 'Кнопки')}${col('label', 'Яблоко')}</div><p class="mute">Если цвет плохо читается, RIMMA сама сделает его чуть темнее или светлее.</p>` : v.pal === 'cover' ? '<p class="mute">Цвета меняются вместе с песней. Работает для обложек, которые разрешают прочитать цвет.</p>' : ''}`) +
      box('Фон', seg('bg', { plain: 'Ровный', glow: 'Сияние', cover: 'Обложка песни', photo: 'Своё фото' }) + (v.bg === 'photo' ? `<div class="row"><button class="btn alt" data-do="lkPhoto">${this.photo ? 'Заменить фото' : 'Выбрать фото'}</button></div><p class="mute">Фото остаётся на этом устройстве.</p>` : '') + (v.bg !== 'plain' ? rng('dim', 'Приглушить', 0, 85) : '') + (['cover', 'photo'].includes(v.bg) ? rng('soft', 'Размытие фона', 0, 100) : '') + (v.bg === 'glow' ? sw('move', 'Медленное движение', 'Чуть быстрее расходует батарею') : '')) +
      box('Пластинка', seg('vinyl', { black: 'Чёрный винил', smoke: 'Дымчатый', white: 'Белый', deck: 'В цвет корпуса', own: 'Свой цвет' }) + (v.vinyl === 'own' ? `<div class="cls">${col('vcol', 'Винил')}</div>` : '') + rng('groove', 'Яркость дорожек', 0, 200) + `<label class="tx"><span>Надпись на корпусе</span><input type="text" id="lk-name" data-nm maxlength="14" autocomplete="off" value="${esc(v.name)}"></label>`) +
      box('Текст и форма', seg('head', Object.fromEntries(Object.entries(this.heads).map(([k, h]) => [k, `<span style='font-family:${h[1].replace(/"/g, '&quot;')};font-weight:${h[2]}'>${h[0]}</span>`]))) + rng('size', 'Размер текста', 90, 125) + rng('round', 'Скругление', 0, 160) + sw('tabs', 'Подписи под значками вкладок')) +
      box('Главная и запуск', `<p>Открывать при запуске</p>${seg('start', { auto: 'Само решит', hits: 'Главную', lib: 'Медиатеку', find: 'Поиск', lists: 'Плейлисты' })}<p>Что показывать на главной</p><div class="ord">${v.order.map((k, i) => `<div class="line" data-part="${k}"><button class="sw" role="switch" data-part-sw aria-checked="${!v.hide.includes(k)}" aria-label="${this.parts[k]}"></button><b>${this.parts[k]}</b><button class="ib" data-mv="-1" ${i ? '' : 'disabled'} aria-label="Выше: ${this.parts[k]}"><svg class="i" style="rotate:180deg"><use href="#i-down"/></svg></button><button class="ib" data-mv="1" ${i < v.order.length - 1 ? '' : 'disabled'} aria-label="Ниже: ${this.parts[k]}">${ic('down')}</button></div>`).join('')}</div>`) +
      box('Мои виды', `<div class="row">${this.saved.map((x, i) => `<span class="kit"><button class="btn alt" data-kit="${i}"><i style="background:${this.pals[x.v.pal] ? `light-dark(${this.pals[x.v.pal][1]},${this.pals[x.v.pal][2]})` : x.v.deck}"></i>${esc(x.name)}</button><button class="ib" data-kitx="${i}" aria-label="Удалить вид ${esc(x.name)}">${ic('x', 'sm')}</button></span>`).join('')}<button class="btn" data-do="lkSave">${ic('plus', 'sm')}Сохранить этот вид</button></div><div class="row"><button class="btn alt" data-do="lkReset">Вернуть как было вначале</button></div><p class="mute">Оформление переносится на связанные устройства, кроме своего фото.</p>`) + '</div>';
  },
  again() { const m = $('#view'), y = m.scrollTop, id = document.activeElement?.id, a = document.activeElement?.dataset || {}, q = a.lk ? `[data-lk="${a.lk}"][data-v="${a.v}"]` : a.sw ? `[data-sw="${a.sw}"]` : id ? '#' + id : ''; UI.draw(); m.scrollTop = y; if (q) $(q)?.focus({ preventScroll: true }); },
};

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-lk],[data-sw],[data-part-sw],[data-mv],[data-kit],[data-kitx]'); if (!b) return; const d = b.dataset, v = Look.v;
  if (d.lk) { if (d.lk === 'bg' && d.v === 'photo' && !Look.photo) { await Look.set({ bg: 'photo' }); Look.again(); return $('#pickImg').click(); } const x = { [d.lk]: d.v }; if (d.lk === 'bg' && ['cover', 'photo'].includes(d.v)) x.dim = Math.max(v.dim, 45); if (d.lk === 'style' && d.v === 'glass' && v.bg === 'plain') x.bg = 'glow'; if (d.lk === 'pal' && d.v === 'own' && v.pal !== 'own' && Look.pals[v.pal]) { const p = Look.pals[v.pal], k = Look.dark() ? 2 : 1; Object.assign(x, { deck: p[k], act: p[k + 2], label: p[5] }); } await Look.set(x); if (d.v === 'cover' && d.lk === 'pal' && P.cur) Look.track(P.cur); }
  if (d.sw) await Look.set({ [d.sw]: !v[d.sw] }); const k = b.closest('[data-part]')?.dataset.part;
  if ('partSw' in d) await Look.set({ hide: v.hide.includes(k) ? v.hide.filter(x => x !== k) : [...v.hide, k] });
  if (d.mv) { const o = [...v.order], i = o.indexOf(k), j = i + +d.mv; [o[i], o[j]] = [o[j], o[i]]; await Look.set({ order: o }); }
  if (d.kit) { await Look.set({ ...Look.saved[d.kit].v }); toast(`Вид «${Look.saved[d.kit].name}»`); } if (d.kitx) { Look.saved.splice(+d.kitx, 1); await DB.put('kv', Look.saved, 'looks'); }
  Look.again();
});
document.addEventListener('input', e => {
  const t = e.target, d = t.dataset; if (d.rg) { t.style.setProperty('--v', (t.value - t.min) / (t.max - t.min) * 100 + '%'); t.parentNode.querySelector('output').textContent = t.value + d.u; Look.set({ [d.rg]: +t.value }, true); }
  if (d.cl) Look.set({ [d.cl]: t.value }, true); if ('nm' in d) Look.set({ name: t.value }, true);
});
