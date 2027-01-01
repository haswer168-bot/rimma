'use strict';
// Пластинка: дорожки колышутся от музыки, пройденные окрашены, игла показывает позицию и перетаскивается.
const Disc = {
  C: [46, 52], PV: [90, 12], L: 54.5, out: 39.5, inn: 17, spin: 0, last: 0, img: null, drag: false,
  init() {
    this.cv = $('#disc'); this.g = this.cv.getContext('2d'); this.arm = $('#arm'); this.calm = matchMedia('(prefers-reduced-motion:reduce)');
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe($('#stage'));
    this.dark = matchMedia('(prefers-color-scheme:dark)'); this.dark.addEventListener('change', () => this.fit());
    this.mo = new MutationObserver(() => this.fit()); this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const st = $('#stage'), at = e => {
      const r = st.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 100;
      return this.toP(Math.hypot(...this.needle(Math.atan2(y - this.PV[1], x - this.PV[0])).map((v, i) => v - this.C[i])));
    };
    st.addEventListener('pointerdown', e => { if (!e.target.closest('#arm') || !P.cur || P.live || !P.dur()) return; e.preventDefault(); st.setPointerCapture(e.pointerId); this.drag = true; this.arm.classList.add('drag'); });
    st.addEventListener('pointermove', e => { if (this.drag) { this.p = at(e); this.swing(); $('#tC').textContent = fmt(this.p * P.dur()); } });
    const up = () => { if (!this.drag) return; this.drag = false; this.arm.classList.remove('drag'); P.seek(this.p * P.dur()); };
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    const loop = t => { requestAnimationFrame(loop); const dt = Math.min(60, t - this.last); this.last = t; if (!this.visible() || !(P.want || this.dirty)) return; if (P.want && !P.busy && !this.calm.matches) this.spin += dt / 1000 * Math.PI * 1.11; this.draw(); };
    requestAnimationFrame(loop);
  },
  visible: () => !document.hidden && !$('#pDisc').hidden && (innerWidth >= 860 || $('#deck').classList.contains('open')),
  needle(a) { return [this.PV[0] + this.L * Math.cos(a), this.PV[1] + this.L * Math.sin(a)]; },
  toP(r) { return Math.max(0, Math.min(1, (this.out - r) / (this.out - this.inn))); },
  swing() {
    const rest = !P.cur, r = this.out - (this.out - this.inn) * (this.p || 0), dx = this.C[0] - this.PV[0], dy = this.C[1] - this.PV[1], D = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) - Math.acos((this.L ** 2 + D ** 2 - r ** 2) / (2 * this.L * D));
    this.arm.style.transform = `rotate(${rest ? -8 : (a * 180 / Math.PI - 90).toFixed(2)}deg)`; this.arm.classList.toggle('run', P.want);
  },
  fit() { const w = this.cv?.clientWidth; if (!w) return; this.cv.width = this.cv.height = Math.round(w * Math.min(2, devicePixelRatio || 1)); this.deck2 = getComputedStyle($('.fader') || document.body, '::before').backgroundColor; this.dirty = true; this.draw(); },
  async track(t) { this.img = null; this.dirty = true; const u = await Lib.art(t); if (!u || P.cur !== t) return; const im = new Image(); im.onload = () => { if (P.cur === t) { this.img = im; this.dirty = true; } }; im.src = u; },
  tick() { if (!this.drag) { const d = P.dur(); this.p = P.live || !d ? 0 : (P.el.getAttribute('src') ? P.time() : P.resumeAt || 0) / d; this.swing(); } this.dirty = true; },
  draw() {
    const c = this.g, S = this.cv.width / 100, [cx, cy] = this.C, TAU = Math.PI * 2, C = this.col; if (!S || !C) return; this.dirty = false;
    c.setTransform(S, 0, 0, S, 0, 0); c.clearRect(0, 0, 100, 100);
    const ring = (r, col) => { c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fillStyle = col; c.fill(); };
    ring(45, this.deck2); ring(42.6, C.vinyl);
    c.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 72; i++) { const a = i / 72 * TAU + this.spin; c.beginPath(); c.arc(cx + Math.cos(a) * 43.8, cy + Math.sin(a) * 43.8, .32, 0, TAU); c.fill(); }   // стробоскопические метки на диске
    let bins = null; if (P.el === P.fxEl && P.an && P.want) { bins = this.bins ||= new Uint8Array(P.an.frequencyBinCount); P.an.getByteFrequencyData(bins); }
    const N = 28, needle = this.out - (this.out - this.inn) * (this.p || 0); c.lineWidth = .28;
    for (let k = 0; k < N; k++) {
      const r = 40.6 - k * .88, v = bins ? (bins[Math.floor(2 * 1.2 ** k) % bins.length] / 255) ** 1.6 : 0, done = P.cur && !P.live && r >= needle;
      c.strokeStyle = done ? `rgba(${C.done},${Math.min(1, (.5 + .5 * v) * (.3 + .7 * C.k))})` : `rgba(${C.line},${Math.min(1, (.13 + .6 * v) * C.k)})`; c.beginPath();
      if (v < .03) c.arc(cx, cy, r, 0, TAU);
      else for (let j = 0, m = 5 + k % 7, a = v * 1.15; j <= 96; j++) { const f = j / 96 * TAU, q = r + Math.sin(f * m + this.spin * 2 + k) * a; c[j ? 'lineTo' : 'moveTo'](cx + Math.cos(f) * q, cy + Math.sin(f) * q); }
      c.stroke();
    }
    const gl = c.createConicGradient(-.9, cx, cy); for (const [o, a] of [[0, 0], [.06, .17], [.12, 0], [.5, 0], [.56, .13], [.62, 0], [1, 0]]) gl.addColorStop(o, `rgba(255,255,255,${a})`); ring(42.5, gl);
    c.save(); c.translate(cx, cy); c.rotate(this.spin); c.beginPath(); c.arc(0, 0, 14.5, 0, TAU); c.clip();
    if (this.img) { const k = 29 / Math.min(this.img.width, this.img.height), w = this.img.width * k, h = this.img.height * k; c.drawImage(this.img, -w / 2, -h / 2, w, h); }
    else {
      c.fillStyle = C.lab; c.fillRect(-15, -15, 30, 30); c.fillStyle = C.two; c.fillRect(-15, 3.2, 30, 12); c.textAlign = 'center';
      const cut = (s, w) => { while (s.length > 3 && c.measureText(s).width > w) s = s.replace(/.…?$/, '') + '…'; return s; };
      c.fillStyle = Look.ink(C.lab); c.font = '2.9px Dela,sans-serif'; c.fillText(cut(P.cur?.title || Look.v.name || 'RIMMA', 21), 0, -5); c.fillStyle = Look.ink(C.two); c.font = '600 2.2px Golos,sans-serif'; c.fillText(cut(P.cur?.artist || '33 оборота', 20), 0, 7.6);
    }
    c.restore(); ring(1.1, C.vinyl); ring(.7, '#f6f1f3');
  },
};
