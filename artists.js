'use strict';
// Исполнители: выбор при первом входе, поиск по никам с опечатками и похожие артисты.
// Фото и похожих даёт Deezer. Если он недоступен: MusicBrainz + ListenBrainz, а для известных имён список ниже.

const Who = {
  // «Имя=прозвище,ещё одно». Внутри группы соседи похожи друг на друга.
  groups: {
    'Русский рэп': 'Miyagi & Andy Panda=мияги,эндшпиль,энди панда|Скриптонит=скрип,skryptonite|MACAN=макан|Баста=ноггано,basta|Kizaru=кизару|Big Baby Tape=тейп,бэби тейп|OG Buda=ог буда|MAYOT=майот|Платина=platina|Toxi$=токсис|ICEGERGERT=айсгергерт|Каста=kasta|Guf=гуф,гуфи|Oxxxymiron=оксимирон,окси|Noize MC=нойз|Хаски=husky|PHARAOH=фараон,фара|ATL=атл|Jah Khalib=джа халиб|Markul=маркул|Obladaet=обладает|Элджей=eldzhey,элжей|Aarne=аарне|SALUKI=салюки',
    'Русский поп': 'Zivert=зиверт|ANNA ASTI=анна асти|JONY=джони|HammAli & Navai=хаммали,наваи|Artik & Asti=артик и асти|Мари Краймбрери=краймбрери|NILETTO=нилетто|Клава Кока=кока|МакSим=максим,maksim|Ваня Дмитриенко=дмитриенко|Люся Чеботина=чеботина|Егор Крид=крид,kreed|LOBODA=лобода|Ёлка=elka|Дима Билан=билан|Полина Гагарина=гагарина|Dabro=дабро|Три дня дождя=тдд|IOWA=айова|Тима Белорусских=белорусских',
    'Русский рок': 'Кино=цой,kino|Король и Шут=киш,горшок|Сплин=splean|Би-2=би2,bi-2|Земфира=zemfira|Nautilus Pompilius=наутилус|Агата Кристи=агата|Мумий Тролль=лагутенко,троль|Ленинград=шнур,шнуров|ДДТ=шевчук,ddt|Ария=кипелов,aria|Порнофильмы=порники|Нервы=мильковский|LOUNA=луна,лоуна|Lumen=люмен|Звери=зверь|Три дня дождя=тдд|Lumen=люмен',
    'Русское инди': 'Дайте танк (!)=дайте танк|Molchat Doma=молчат дома|Буерак=buerak|Cream Soda=крем сода|Монеточка=монетка|АИГЕЛ=aigel,аигел|Алёна Швец=швец|Дора=dora|мэйби бэйби=мейби бейби|Пошлая Молли=молли|Электрофорез=electroforez|Увула=uvula|Shortparis=шортпарис|DEAD BLONDE=дед блонд|ssshhhiiittt!=шшшит|Перемотка=перемотка|Кис-Кис=кискис|ICP=айсипи',
    'Хип-хоп': 'Eminem=эминем,slim shady|Drake=дрейк|Kendrick Lamar=кендрик|Travis Scott=трэвис скотт|Kanye West=канье,ye|Playboi Carti=карти|21 Savage=савадж|Future=фьюче|Metro Boomin=метро бумин|Tyler, The Creator=тайлер|A$AP Rocky=асап рокки|Post Malone=пост малон|Don Toliver=дон толивер|Lil Peep=лил пип|XXXTENTACION=тентасьон|Juice WRLD=джус ворлд|50 Cent=фифти сент|Snoop Dogg=снуп дог|Ken Carson=кен карсон',
    'Поп': 'The Weeknd=уикенд,викенд|Billie Eilish=билли айлиш|Dua Lipa=дуа липа|Sabrina Carpenter=сабрина|Taylor Swift=тейлор свифт|Ariana Grande=ариана|Bruno Mars=бруно марс|Rihanna=рианна|Lady Gaga=леди гага|Lana Del Rey=лана дель рей|Olivia Rodrigo=оливия родриго|Harry Styles=гарри стайлс|Ed Sheeran=эд ширан|Adele=адель|Justin Bieber=бибер|Charli xcx=чарли|Chappell Roan=чапел роан|SZA=сза',
    'Рок и метал': 'Linkin Park=линкин парк|Metallica=металлика|Nirvana=нирвана|Queen=квин|Rammstein=рамштайн|System Of A Down=соад,систем оф э даун|Slipknot=слипкнот|AC/DC=эйси диси|Red Hot Chili Peppers=перцы,рхчп|Green Day=грин дей|Muse=мьюз|Radiohead=радиохед|Bring Me The Horizon=бмтх|The Beatles=битлз|Pink Floyd=пинк флойд|Deftones=дефтонс|Korn=корн|Måneskin=манескин|Imagine Dragons=драгонс|Twenty One Pilots=пайлотс',
    'Инди': 'Arctic Monkeys=арктик манкис,мартышки|Tame Impala=тейм импала|Cigarettes After Sex=сигареты|The Neighbourhood=нейборхуд|Gorillaz=гориллаз|Mac DeMarco=мак демарко|TV Girl=тв герл|Beach House=бич хаус|The Strokes=строукс|alt-J=альт джей|Florence + The Machine=флоренс|Glass Animals=гласс энималс|The Smiths=смитс|Joy Division=джой дивижн|Lana Del Rey=лана',
    'Электроника': 'Daft Punk=дафт панк|The Prodigy=продиджи|Skrillex=скриллекс|Avicii=авичи|Fred again..=фред|Calvin Harris=келвин харрис|David Guetta=гетта|Martin Garrix=гаррикс|Kavinsky=кавински|Justice=джастис|Crystal Castles=кристал каслс|Aphex Twin=афекс твин|Boards of Canada=бордс|deadmau5=дедмаус|Swedish House Mafia=шведы|Disclosure=дисклоужер|Peggy Gou=пегги гу',
    'K-pop': 'BTS=бтс|BLACKPINK=блэкпинк|Stray Kids=стрей кидс|NewJeans=ньюджинс|aespa=эспа|TWICE=твайс|LE SSERAFIM=лесерафим|ENHYPEN=энхайпен|(G)I-DLE=айдл|SEVENTEEN=севентин|IVE=айв|ATEEZ=атиз|TXT=тхт|Red Velvet=ред вельвет',
    'Фонк': 'Kordhell=кордхелл|DVRST=дварст|INTERWORLD=интерворлд|MoonDeity=мундейти|PlayaPhonk=плайя|Hensonn=хенсон|Pharmacist=фармацист|Dxrk ダーク=дарк|S3BZS=себз|KSLV Noh=кслв|SHADXWBXRN=шэдоуборн|Ghostface Playa=гостфейс',
  },
  bad: 0, off: false, mem: new Map(), songsOf: new Map(), busy: 0, wait: [],

  /* ── имена ── */
  // Общий ключ для «Мияги», «Miyagi» и «miagi»: кириллица в латиницу, похожие звуки в один знак, повторы долой
  key(s) {
    const T = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ы: 'i', э: 'e', ю: 'iu', я: 'ia', ь: '', ъ: '' };
    return String(s).toLowerCase().replace(/\$/g, 's').normalize('NFD').replace(/[\u0300-\u0305\u0307-\u036f]/g, '').normalize('NFC').replace(/[а-яё]/g, c => T[c] ?? c).replace(/&|\+/g, ' ').replace(/ck|c(?!h)|q/g, 'k').replace(/ph/g, 'f').replace(/kh/g, 'h').replace(/x/g, 'ks').replace(/w/g, 'v').replace(/zh/g, 'j').replace(/[yj](?=[aeiou])|y/g, 'i').replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/(.)\1+/g, '$1').replace(/\s+/g, ' ').trim();
  },
  id(s) { return this.key(s).replace(/ /g, '') || String(s).toLowerCase(); },
  // «rbyj» → «кино»: забыли переключить раскладку
  swap(s) { const a = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`", b = 'йцукенгшщзхъфывапролджэячсмитьбюё', from = /[а-яё]/i.test(s) ? b : a, to = from === a ? b : a; return [...s.toLowerCase()].map(c => to[from.indexOf(c)] ?? c).join(''); },
  lev(a, b) { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = r; } return p[b.length]; },
  near(q, name) {
    const a = this.key(q), b = this.key(name); if (!a || !b) return 0; if (a === b || a.replace(/ /g, '') === b.replace(/ /g, '')) return 1;
    if (b.startsWith(a)) return .94; const w = b.split(' '); if (w.includes(a)) return .92; if (w.some(x => x.startsWith(a))) return .88; if (a.length > 2 && b.includes(a)) return .78;
    const sim = x => 1 - this.lev(a, x) / Math.max(a.length, x.length); return Math.max(sim(b), ...w.map(x => sim(x) * .95), sim(b.slice(0, a.length)) * .93) * .9;
  },
  seeds() {
    if (this.all) return this.all; const m = new Map();
    for (const [g, s] of Object.entries(this.groups)) for (const x of s.split('|')) { const [name, al = ''] = x.split('='), k = this.id(name), h = m.get(k) || { name, al: [], g: [] }; h.al.push(...al.split(',').filter(Boolean)); if (!h.g.includes(g)) h.g.push(g); m.set(k, h); }
    return this.all = [...m.values()];
  },
  // Одна карточка на артиста, откуда бы он ни пришёл
  card(a) { const k = this.id(a.name), h = this.mem.get(k); if (h) { h.dz ||= a.dz; h.art ||= a.art; h.fans ||= a.fans; return h; } const n = { name: a.name, k, dz: a.dz || 0, art: a.art || '', fans: a.fans || 0, mb: a.mb || '' }; this.mem.set(k, n); return n; },

  /* ── каталоги ── */
  async dz(path, o = {}) {
    if (this.off || PREVIEW || !navigator.onLine) throw new Error('Deezer выключен');
    if (this.busy >= 5) await new Promise(r => this.wait.push(r)); this.busy++;
    try { const d = await getScript(`https://api.deezer.com/${path}?${Q({ ...o, output: 'jsonp' })}`, 7000); if (d?.error) throw Object.assign(new Error(d.error.message), { api: d.error.code }); this.bad = 0; return d.data || d; }
    catch (e) { if (!e.api && ++this.bad >= 3) this.off = true; throw e; } finally { this.busy--; this.wait.shift()?.(); }
  },
  fromDz(a) { return this.card({ name: a.name, dz: a.id, art: /\/artist\/\//.test(a.picture_medium || '') ? '' : https(a.picture_medium), fans: a.nb_fan }); },
  async info(a) {   // фото и номер в Deezer для артиста, которого знаем только по имени
    if (a.dz || a.asked) return a; a.asked = true;
    try { const r = await this.dz('search/artist', { q: a.name, limit: 5 }), h = r.find(x => this.id(x.name) === a.k) || r.find(x => this.near(a.name, x.name) > .85); if (h) { a.dz = h.id; a.art ||= /\/artist\/\//.test(h.picture_medium || '') ? '' : https(h.picture_medium); a.fans ||= h.nb_fan; const t = Lib.tracks.get('artist:' + a.k); if (t && !t.art && a.art) { t.art = a.art; DB.put('tracks', t); } } } catch (e) { if (!this.off) a.asked = false; }
    return a;
  },
  async find(q) {
    q = q.trim().slice(0, 80); if (!q) return []; const alt = this.swap(q), score = a => Math.max(this.near(q, a.name), ...(a.al || []).map(x => this.near(q, x)), this.near(alt, a.name) * .9, ...(a.al || []).map(x => this.near(alt, x) * .9));
    const res = new Map(), put = (a, s) => { const c = this.card(a); if ((res.get(c) ?? -1) < s) res.set(c, s); };
    for (const s of this.seeds()) { const v = score(s); if (v > .62) put(s, v + .12); }
    const ask = [q]; const lat = this.key(q); if (/[а-яё]/i.test(q) && lat !== q) ask.push(lat); else if (!res.size && /^[a-z\[\];',.` ]+$/i.test(q)) ask.push(alt);
    try { const r = (await Promise.allSettled(ask.map(x => this.dz('search/artist', { q: x, limit: 15 })))).flatMap(x => x.status === 'fulfilled' ? [x.value] : []); if (!r.length) throw new Error('нет ответа'); r.forEach((l, n) => l.forEach((x, i) => { const a = this.fromDz(x), v = Math.max(this.near(q, x.name), this.near(alt, x.name) * .9); if (v > .5 || !n && i < 3) put(a, v + Math.min(.2, Math.log10((x.nb_fan || 0) + 1) / 35)); })); }
    catch { if (!PREVIEW && navigator.onLine) try { const d = await getJSON('https://musicbrainz.org/ws/2/artist?' + Q({ query: q, fmt: 'json', limit: 15 }), 9000); for (const x of d.artists || []) put({ name: x.name, mb: x.id }, Math.max(this.near(q, x.name), ...(x.aliases || []).map(y => this.near(q, y.name) * .98), (x.score || 0) / 160)); } catch (e) { console.warn('musicbrainz', e); } }
    return [...res].sort((a, b) => b[1] - a[1]).slice(0, 18).map(x => x[0]);
  },
  neighbours(a) {
    const s = this.seeds().find(x => this.id(x.name) === a.k); if (!s) return []; const out = [];
    for (const g of s.g) { const l = this.groups[g].split('|').map(x => x.split('=')[0]), i = l.findIndex(x => this.id(x) === a.k); for (let d = 1; d < l.length; d++) for (const j of [i + d, i - d]) if (l[j]) out.push(l[j]); }
    return [...new Set(out)].map(name => this.card({ name }));
  },
  async like(a) {
    if (a.sim) return a.sim; let r = [];
    try { await this.info(a); if (a.dz) r = (await this.dz(`artist/${a.dz}/related`, { limit: 20 })).map(x => this.fromDz(x)); } catch { /* идём дальше */ }
    if (!r.length) r = this.neighbours(a);
    if (!r.length && !PREVIEW && navigator.onLine) try {
      a.mb ||= (await getJSON('https://musicbrainz.org/ws/2/artist?' + Q({ query: `artist:"${a.name.replace(/["\\]/g, '')}"`, fmt: 'json', limit: 1 }), 9000)).artists?.[0]?.id;
      if (a.mb) r = (await getJSON(`https://labs.api.listenbrainz.org/similar-artists/json?${Q({ artist_mbids: a.mb, algorithm: 'session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30' })}`, 25000)).filter(x => x.name && x.artist_mbid !== a.mb).slice(0, 20).map(x => this.card({ name: x.name, mb: x.artist_mbid }));
    } catch (e) { console.warn('listenbrainz', e); }
    r = r.filter(x => x.k !== a.k); if (r.length) a.sim = r; return r;
  },
  // Популярные песни артиста из каталога iTunes. Играют так же, как чарт: клип целиком, а если его нет, отрывок.
  async songs(a) {
    if (this.songsOf.has(a.k)) return this.songsOf.get(a.k); const own = [];
    if (Yt.has) try { const y = await Yt.top(a); if (y?.songs.length) { a.stat = y; if (!a.art && y.ch?.art) a.art = y.ch.art; this.songsOf.set(a.k, y.songs); return y.songs; } } catch (e) { console.warn('yt top', e); }
    for (const country of ['DE', 'RU', 'US']) { try { const d = await getScript('https://itunes.apple.com/search?' + Q({ term: a.name, media: 'music', entity: 'song', attribute: 'artistTerm', limit: 40, country }), 9000); for (const x of d.results || []) if (this.near(a.name, x.artistName) > .74 && !own.some(o => this.id(o.title) === this.id(x.trackName))) own.push({ id: 'hit:' + x.trackId, kind: 'hit', title: x.trackName, artist: x.artistName, album: '', duration: 30, url: https(x.previewUrl), art: https(x.artworkUrl100).replace(/\/\d+x\d+bb/, '/300x300bb'), page: https(x.trackViewUrl), canSave: false }); } catch (e) { console.warn('itunes', country, e); } if (own.length > 5) break; }
    let r = own.slice(0, 30).map(t => Lib.note(t)); if (!r.length && Yt.clips) r = (await Ext.search(a.name + ' клип')).filter(t => this.near(a.name, t.title) > .7 || this.near(a.name, t.artist) > .7);
    if (r.length) this.songsOf.set(a.k, r); return r;
  },

  /* ── выбранные ── */
  // Хранятся как записи медиатеки вида artist, поэтому сами попадают в синхронизацию и запасную копию
  chosen() { return [...Lib.tracks.values()].filter(t => t.kind === 'artist').sort((a, b) => a.added - b.added).map(t => this.card({ name: t.title, art: t.art })); },
  has(a) { return Lib.tracks.has('artist:' + a.k); },
  async toggle(a) { const id = 'artist:' + a.k; if (this.has(a)) { await Lib.remove(Lib.tracks.get(id)); return false; } await Lib.keep({ id, kind: 'artist', title: a.name, artist: '', album: '', duration: 0, art: a.art, inLib: false }); return true; },

  /* ── карточка-пластинка ── */
  rec(a, o = {}) { const on = o.pick && this.has(a); return `<button class="rec${on ? ' sel' : ''}" data-k="${esc(a.k)}" ${o.pick ? `aria-pressed="${on}"` : 'data-do="artist"'}><span class="vin" data-who="${esc(a.k)}"><span class="lab" style="--k:${tint(a.name)}">${/^https:/.test(a.art) ? `<img src="${esc(a.art)}" alt="" referrerpolicy="no-referrer">` : esc([...a.name.replace(/[^\p{L}\p{N} ]/gu, '')].slice(0, 2).join('') || '♪')}</span></span><b>${esc(a.name)}</b>${o.from ? `<small>как ${esc(o.from)}</small>` : ''}</button>`; },
  // Фото подгружаем, только когда карточка видна
  watch(root) {
    this.io ||= new IntersectionObserver(es => es.forEach(async e => { if (!e.isIntersecting) return; this.io.unobserve(e.target); const a = this.mem.get(e.target.dataset.who); if (!a || a.art) return; await this.info(a); const l = $('.lab', e.target); if (/^https:/.test(a.art) && l && !$('img', l)) { const im = new Image(); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onload = () => l.replaceChildren(im); im.src = a.art; } }), { rootMargin: '150px' });
    $$('[data-who]', root).forEach(x => this.io.observe(x));
  },

  /* ── экран выбора ── */
  open() {
    if ($('#who')) return; if (P.el === P.yt && P.want) P.pause();   // выбор артистов на весь экран закрыл бы окошко YouTube
    const d = document.createElement('dialog'), all = Object.keys(this.groups); d.id = 'who';
    d.innerHTML = `<div class="wtop"><svg class="wm" role="img" aria-label="RIMMA"><use href="#rimma"/></svg><h1>Кого слушаем?</h1><p>Выбери хотя бы трёх. Нажимаешь на артиста, и рядом появляются похожие.</p><input type="search" id="whoQ" autocomplete="off" spellcheck="false" placeholder="Имя или ник, можно с ошибкой" aria-label="Найти исполнителя"><div class="chips" role="group" aria-label="Жанр"><button data-g="" aria-pressed="true">Все</button>${all.map(g => `<button data-g="${esc(g)}" aria-pressed="false">${esc(g)}</button>`).join('')}</div></div><div class="recs" id="whoL"></div><div class="wend"><span id="whoN" aria-live="polite"></span><button class="btn" id="whoOk">Пропустить</button></div>`;
    document.body.append(d); const L = $('#whoL', d), q = $('#whoQ', d); let group = '', job = 0, timer;
    const show = (l, note) => { const s = new Set(); L.innerHTML = l.filter(a => !s.has(a.k) && s.add(a.k)).map(a => this.rec(a, { pick: 1 })).join('') || `<p class="note">${note}</p>`; L.scrollTop = 0; this.watch(L); };
    const base = () => { const c = this.chosen(); if (group) return show(this.groups[group].split('|').map(x => this.card({ name: x.split('=')[0] }))); const g = all.map(x => this.groups[x].split('|').map(y => y.split('=')[0])), mix = []; for (let i = 0; i < 5; i++) for (const l of g) if (l[i]) mix.push(l[i]); show([...c, ...mix.map(name => this.card({ name }))]); };
    const count = () => { const n = this.chosen().length; $('#whoN', d).textContent = n ? `Выбрано: ${n}` : ''; $('#whoOk', d).textContent = n ? 'Готово' : 'Пропустить'; };
    q.oninput = () => { clearTimeout(timer); const v = q.value.trim(), j = ++job; if (!v) return base(); timer = setTimeout(async () => { L.innerHTML = '<div class="spin" role="status" aria-label="Ищу"></div>'; const r = await this.find(v).catch(() => []); if (j === job) show(r, 'Никого не нашлось. Попробуй написать иначе, например латиницей.'); }, 350); };
    d.onclick = async e => {
      const g = e.target.closest('[data-g]'); if (g) { group = g.dataset.g; $$('[data-g]', d).forEach(x => x.setAttribute('aria-pressed', x === g)); q.value = ''; job++; return base(); }
      const b = e.target.closest('.rec'); if (!b) return; const a = this.mem.get(b.dataset.k), on = await this.toggle(a); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); count(); if (!on || b.dataset.done) return; b.dataset.done = 1;
      const wait = document.createElement('span'); wait.className = 'rec ghost'; wait.innerHTML = '<span class="vin"></span><small>Ищу похожих</small>'; b.after(wait);
      const have = new Set($$('.rec', L).map(x => x.dataset.k)), sim = (await this.like(a).catch(() => [])).filter(x => !have.has(x.k) && !this.has(x)).slice(0, 6); if (!wait.isConnected) return;
      wait.insertAdjacentHTML('afterend', sim.map(x => this.rec(x, { pick: 1, from: a.name })).join('')); let n = wait.nextElementSibling; for (let i = 0; i < sim.length; i++) { n.classList.add('new'); n = n.nextElementSibling; } wait.remove(); this.watch(L);
    };
    const end = () => d.close(); $('#whoOk', d).onclick = end; d.addEventListener('close', () => { clearTimeout(timer); d.remove(); DB.put('kv', Date.now(), 'who').catch(() => {}); UI.mine = null; if (this.chosen().length) UI.go('hits'); else UI.refresh(); }, { once: true });
    base(); count(); d.tabIndex = -1; d.showModal(); d.focus({ preventScroll: true });
  },

  // Микс: по несколько песен от выбранных артистов и одного-двух похожих
  async mix() {
    const sh = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), c = sh(this.chosen()).slice(0, 7); const extra = (await Promise.all(c.slice(0, 2).map(a => this.like(a).catch(() => [])))).map(l => l[Math.floor(Math.random() * Math.min(5, l.length))]).filter(Boolean);
    return sh((await Promise.all([...c, ...extra].map(a => Mixes.songs(a).then(l => sh(l.slice(0, 12)).slice(0, 4), () => [])))).flat());
  },
  async maybe() {   // «может понравиться»: те, кто похож сразу на нескольких выбранных
    const c = this.chosen().slice(-6), n = new Map(); for (const l of await Promise.all(c.map(a => this.like(a).catch(() => [])))) l.slice(0, 15).forEach((x, i) => { if (!this.has(x)) n.set(x, (n.get(x) || 0) + 1 + (15 - i) / 30); });
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 14).map(x => x[0]);
  },
};
