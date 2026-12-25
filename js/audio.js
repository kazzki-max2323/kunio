// 効果音とBGM。音源ファイルは使わず、その場で合成する
'use strict';
const Sound = {
  ctx: null, on: true, tune: null,
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    this.ctx = new A();
    this.out = this.ctx.createGain(); this.out.gain.value = this.on ? .5 : 0; this.out.connect(this.ctx.destination);
    this.music = this.ctx.createGain(); this.music.gain.value = .34; this.music.connect(this.out);
    setInterval(() => this.tick(), 60);
  },
  toggle() { this.on = !this.on; if (this.out) this.out.gain.value = this.on ? .5 : 0; return this.on; },
  tone(f, len, o = {}) {
    const c = this.ctx; if (!c || !this.on) return;
    const t = o.at || c.currentTime + (o.wait || 0), g = c.createGain(), s = c.createOscillator();
    s.type = o.type || 'triangle'; s.frequency.setValueAtTime(f, t);
    if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + len);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(o.vol || .25, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    s.connect(g).connect(o.bus || this.out); s.start(t); s.stop(t + len + .02);
  },
  hit(len, vol, freq, o = {}) {
    const c = this.ctx; if (!c || !this.on) return;
    if (!this.nb) { this.nb = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = o.at || c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.nb; f.type = o.type || 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    s.connect(f).connect(g).connect(o.bus || this.out); s.start(t, Math.random() * .5, len + .02);
  },
  play(n, k = 0) {
    const T = (...a) => this.tone(...a);
    switch (n) {
      case 'jump': T(300, .2, { to: 720, type: 'square', vol: .1 }); break;
      case 'carrot': T(988, .08, { type: 'square', vol: .09 }); T(1480, .22, { type: 'square', vol: .09, wait: .07 }); break;
      case 'stomp': T(420 * (1 + k * .15), .18, { to: 120, vol: .35 }); this.hit(.08, .3, 1500); break;
      case 'spin': this.hit(.25, .25, 2400, { type: 'bandpass' }); T(500, .2, { to: 900, vol: .08 }); break;
      case 'pound': T(160, .3, { to: 45, type: 'sine', vol: .7 }); this.hit(.2, .5, 700); break;
      case 'crate': this.hit(.18, .5, 1800); T(220, .12, { to: 90, type: 'square', vol: .15 }); break;
      case 'pad': T(220, .4, { to: 1100, vol: .3 }); break;
      case 'hurt': T(520, .35, { to: 130, type: 'sawtooth', vol: .16 }); break;
      case 'medal': [784, 988, 1175, 1568].forEach((f, i) => T(f, .3, { wait: i * .08, vol: .22 })); break;
      case 'check': [659, 880, 1319].forEach((f, i) => T(f, .25, { wait: i * .09, vol: .2 })); break;
      case 'heart': [523, 659, 784].forEach((f, i) => T(f, .2, { wait: i * .06, vol: .22 })); break;
      case 'lost': [494, 466, 392, 330, 262].forEach((f, i) => T(f, .28, { wait: i * .13, vol: .22 })); break;
      case 'clear': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T(f, i === 6 ? .9 : .22, { wait: i * .13, vol: .26, type: 'square' })); break;
      case 'bell': [1568, 2093, 3136].forEach(f => T(f, 1.6, { type: 'sine', vol: .16 })); break;
      case 'boss': T(95, .5, { to: 40, type: 'sawtooth', vol: .4 }); this.hit(.35, .6, 400); break;
    }
  },
  start(L) { this.tune = L && { m: L.tune.split(' '), b: L.bass, step: 30 / L.tempo }; this.i = 0; this.next = this.ctx ? this.ctx.currentTime + .1 : 0; },
  tick() {
    const q = this.tune, c = this.ctx; if (!q || c.state !== 'running') return;
    if (this.next < c.currentTime - .3) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .15) {
      const i = this.i++, m = q.m[i % q.m.length], at = this.next, hz = n => 440 * 2 ** ((n - 69) / 12);
      if (m !== '-') { let n = 1; while (q.m[(i + n) % q.m.length] === '-' && n < 3) n++; this.tone(hz(+m), q.step * n * .95, { at, type: 'square', vol: .16, bus: this.music }); this.tone(hz(+m - 12), q.step * n, { at, vol: .16, bus: this.music }); }
      const b = q.b[(i >> 3) % q.b.length];
      if (i % 2 === 0) this.tone(hz(b + (i % 4 ? 12 : 0)), q.step * 1.5, { at, vol: .42, bus: this.music });
      if (i % 4 === 2) this.hit(.09, .22, 2200, { at, type: 'highpass', bus: this.music }); else if (i % 2) this.hit(.03, .1, 6000, { at, type: 'highpass', bus: this.music });
      this.next += q.step;
    }
  }
};
