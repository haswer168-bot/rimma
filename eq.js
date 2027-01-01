'use strict';
// Эквалайзер-кривая: тянешь точку или рисуешь линию пальцем. Фильтры подстраиваются так, чтобы звук совпадал с нарисованным.
const Eq = {
  saved: [], R: 14, inv: null,
  async init() { this.saved = await DB.get('kv', 'eqs').catch(() => null) || []; },
  // Соседние фильтры усиливают друг друга. Считаем их взаимное влияние один раз и решаем обратную задачу.
  matrix() {
    if (this.inv) return this.inv; const c = new OfflineAudioContext(1, 1, 44100), f = new Float32Array(BANDS), n = BANDS.length, A = Array.from({ length: n }, () => Array(2 * n).fill(0));
    BANDS.forEach((x, j) => { const b = P.band(c, j); b.gain.value = 6; const m = new Float32Array(n), p = new Float32Array(n); b.getFrequencyResponse(f, m, p); m.forEach((v, i) => { A[i][j] = 20 * Math.log10(v) / 6; }); A[j][n + j] = 1; });
    for (let i = 0; i < n; i++) { let p = i; for (let k = i; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; const d = A[i][i]; A[i] = A[i].map(v => v / d); for (let k = 0; k < n; k++) if (k !== i) { const q = A[k][i]; A[k] = A[k].map((v, z) => v - q * A[i][z]); } }
    return this.inv = A.map(r => r.slice(n));
  },
  gains(eq) { try { return this.matrix().map(r => Math.max(-18, Math.min(18, r.reduce((a, v, i) => a + v * eq[i], 0)))); } catch (e) { console.warn('eq', e); return eq; } },

  build() {
    $('#bands').innerHTML = `<i class="probe"></i><canvas aria-hidden="true"></canvas>${BANDS.map((f, i) => { const n = f < 1000 ? f : String(f / 1000).replace('.', ',') + 'к'; return `<div class="knob" role="slider" tabindex="0" aria-orientation="vertical" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="0" aria-label="${n} герц" style="left:${(i + .5) / 8 * 100}%"><output></output></div><span class="hz" style="left:${(i + .5) / 8 * 100}%">${n}</span>`; }).join('')}`;
    const b = $('#bands'), K = $$('.knob', b), put = (i, v) => { v = Math.max(-12, Math.min(12, Math.round(v * 2) / 2)); if (P.eq[i] === v) return; const e = [...P.eq]; e[i] = v; if (!P.fx) P.setFx(true); P.setEq(e); UI.fxUI(); }, at = e => { const r = $('canvas', b).getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 8 - .5, v: (.5 - (e.clientY - r.top) / r.height) * 2 * this.R }; }; let drag = null;
    b.addEventListener('pointerdown', e => { if (e.button) return; const p = at(e), i = Math.max(0, Math.min(7, Math.round(p.x))), r = $('canvas', b).getBoundingClientRect(), dy = Math.abs(p.v - P.eq[i]) / (2 * this.R) * r.height; b.setPointerCapture(e.pointerId); e.preventDefault(); drag = { one: dy < 32 ? i : -1, d: dy < 32 ? P.eq[i] - p.v : 0, x: p.x, v: p.v }; K[i].focus({ preventScroll: true }); if (drag.one < 0) put(i, p.v); K[i].classList.add('hold'); });
    b.addEventListener('pointermove', e => { if (!drag) return; const p = at(e); if (drag.one >= 0) return put(drag.one, p.v + drag.d); const lo = Math.ceil(Math.min(p.x, drag.x) - .25), hi = Math.floor(Math.max(p.x, drag.x) + .25); for (let i = Math.max(0, lo); i <= Math.min(7, hi); i++) { const k = p.x === drag.x ? 1 : Math.max(0, Math.min(1, (i - drag.x) / (p.x - drag.x))); put(i, drag.v + (p.v - drag.v) * k); } drag.x = p.x; drag.v = p.v; });
    const end = () => { drag = null; K.forEach(k => k.classList.remove('hold')); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    K.forEach((k, i) => { k.addEventListener('keydown', e => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (e.key === 'Home') put(i, 0); else if (d) put(i, P.eq[i] + d); else return; e.preventDefault(); e.stopPropagation(); }); k.addEventListener('dblclick', () => put(i, 0)); });
    new ResizeObserver(() => this.draw()).observe(b); const loop = () => { requestAnimationFrame(loop); if (!$('#pEq').hidden && !document.hidden && P.el === P.fxEl && P.want && (innerWidth >= 860 || $('#deck').classList.contains('open'))) this.draw(); }; requestAnimationFrame(loop); this.chips();
  },
  // Плавная линия через точки без лишних горбов
  line(x, eq) { const i = Math.max(0, Math.min(6, Math.floor(x))), t = Math.max(0, Math.min(1, x - i)), s = k => k <= 0 || k >= 7 || (eq[k] - eq[k - 1]) * (eq[k + 1] - eq[k]) <= 0 ? 0 : 2 / (1 / (eq[k] - eq[k - 1]) + 1 / (eq[k + 1] - eq[k])), a = eq[i], b = eq[i + 1], m = s(i), n = s(i + 1); return a * (2 * t ** 3 - 3 * t * t + 1) + m * (t ** 3 - 2 * t * t + t) + b * (3 * t * t - 2 * t ** 3) + n * (t ** 3 - t * t); },
  draw() {
    const cv = $('#bands canvas'), W = cv?.clientWidth, H = cv?.clientHeight; if (!W || !H) return; const r = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); } const g = cv.getContext('2d'), c = getComputedStyle(cv), Y = v => (.5 - v / (2 * this.R)) * H, ink = c.color, mark = c.accentColor; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
    g.strokeStyle = g.fillStyle = ink; g.lineWidth = 1; for (const v of [-12, -6, 0, 6, 12]) { g.globalAlpha = v ? .13 : .4; g.beginPath(); g.moveTo(0, Y(v)); g.lineTo(W, Y(v)); g.stroke(); }
    if (P.el === P.fxEl && P.an && P.want) { const b = this.bins ||= new Uint8Array(P.an.frequencyBinCount); P.an.getByteFrequencyData(b); const hz = P.ctx.sampleRate / 2 / b.length, N = 40; g.globalAlpha = .17; for (let i = 0; i < N; i++) { const x = (i + .5) / N * 8 - .5, k = Math.max(0, Math.min(6, Math.floor(x))), f = BANDS[k] * (BANDS[k + 1] / BANDS[k]) ** (x - k), v = b[Math.min(b.length - 1, Math.round(f / hz))] / 255; g.fillRect(i * W / N + 1, H - v * H * .9, W / N - 2, v * H * .9); } }
    const pts = []; for (let x = 0; x <= W; x += 3) pts.push([x, Y(this.line(x / W * 8 - .5, P.eq))]); pts.push([W, Y(P.eq[7])]); g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.lineTo(W, Y(0)); g.lineTo(0, Y(0)); g.closePath(); g.globalAlpha = .3; g.fillStyle = mark; g.fill(); g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
  },
  ui() { $$('.knob').forEach((k, i) => { const v = P.eq[i]; k.style.setProperty('--y', .5 - v / (2 * this.R)); k.setAttribute('aria-valuenow', v); const s = (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(v)).replace('.', ','); k.setAttribute('aria-valuetext', s + ' дБ'); $('output', k).textContent = s; }); this.draw(); },
  chips() {
    $('#presets').innerHTML = Object.entries(PRESETS).map(([k, [n]]) => `<button data-do="preset" data-k="${k}">${n}</button>`).join('') + this.saved.map(x => `<button data-do="preset" data-k="my:${esc(x.name)}">${esc(x.name)}</button>`).join(''); this.acts();
  },
  acts() { const own = this.saved.find(x => 'my:' + x.name === P.preset), h = own ? `<button class="btn alt" data-do="eqDel">Удалить «${esc(own.name)}»</button>` : P.preset ? '' : '<button class="btn" data-do="eqKeep">Сохранить как своё</button>'; if ($('#eqA').innerHTML !== h) $('#eqA').innerHTML = h; },
  use(k) { const o = k.startsWith('my:') ? this.saved.find(x => 'my:' + x.name === k)?.eq : PRESETS[k]?.[1]; if (!o) return; if (!P.fx) P.setFx(true); P.setEq(o, k); UI.fxUI(); },
  async keep() { const n = (await UI.ask('Название настройки', '', 'Сохранить')).slice(0, 24); if (!n) return; this.saved = [...this.saved.filter(x => x.name !== n), { name: n, eq: [...P.eq] }].slice(-20); await DB.put('kv', this.saved, 'eqs'); P.setEq(P.eq, 'my:' + n); this.chips(); UI.fxUI(); toast(`Сохранено: «${n}»`); },
  async del() { this.saved = this.saved.filter(x => 'my:' + x.name !== P.preset); await DB.put('kv', this.saved, 'eqs'); P.setEq(P.eq, ''); this.chips(); UI.fxUI(); },
};
