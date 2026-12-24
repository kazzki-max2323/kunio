// 音: WebAudioだけで鳴らすチップチューン。曲はすべてオリジナル。
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const freq = n => 440 * 2 ** ((n - 69) / 12);
// トークン1つ = 16分音符。"-"は伸ばす、"."は休み。例: e5 #f4
function parseLine(s) {
  const out = [];
  for (const t of s.trim().split(/\s+/)) {
    if (t === '.') out.push(null);
    else if (t === '-') { for (let i = out.length - 1; i >= 0; i--) if (out[i]) { out[i].len++; break; } out.push(null); }
    else {
      const sh = t[0] === '#' ? 1 : 0;
      out.push({ n: NOTE[t[sh]] + sh + (+t[sh + 1] + 1) * 12, len: 1 });
    }
  }
  return out;
}
// コード進行からベースを作る
function bassLine(roots, pat) {
  const out = [];
  for (const r of roots.split(' ')) {
    const n = parseLine(r)[0].n;
    for (const p of pat) out.push(p === '.' ? null : { n: n + (p === '8' ? 12 : p === '5' ? 7 : 0), len: 1 });
  }
  return out;
}
const SONGS = {
  title: {
    bpm: 132,
    lead: parseLine('a4 - . a4 c5 - d5 - e5 - - - d5 - c5 - ' + 'd5 - . d5 e5 - g5 - e5 - - - - - . . ' + 'a5 - . a5 g5 - e5 - d5 - e5 - g5 - e5 - ' + 'd5 - c5 - d5 - b4 - a4 - - - - - . .'),
    bass: bassLine('a2 f2 d2 e2', '1.1.8.1.1.1.8.5.'), drum: 'k.h.s.hhk.k.s.h.',
  },
  town: {
    bpm: 150,
    lead: parseLine('e5 - g5 - a5 - g5 e5 . e5 d5 - c5 - . . ' + 'd5 - e5 - g5 - e5 d5 . c5 a4 - c5 - . . ' + 'e5 - g5 - a5 - c6 a5 . a5 g5 - e5 - . . ' + 'd5 - d5 e5 d5 - c5 - a4 - c5 - c5 - . . ' + 'f5 - a5 - c6 - a5 f5 . f5 g5 - a5 - . . ' + 'e5 - g5 - c6 - g5 e5 . e5 d5 - e5 - . . ' + 'f5 - f5 e5 d5 - e5 - f5 - g5 - a5 - b5 - ' + 'c6 - - . g5 - e5 - c5 - - - . . . .'),
    bass: bassLine('c3 a2 c3 g2 f2 c3 d3 g2', '1..18.1.5..18.5.'), drum: 'k.h.s.h.k.khs.hh',
  },
  river: {
    bpm: 164,
    lead: parseLine('d5 . d5 f5 . d5 g5 . #g5 g5 f5 - d5 - c5 . ' + 'd5 . d5 f5 . d5 a5 - - - g5 - f5 - d5 . ' + '#a4 . #a4 d5 . #a4 f5 . g5 f5 d5 - #a4 - c5 . ' + 'c5 . e5 . g5 . #a5 . a5 - g5 - e5 - c5 . '),
    bass: bassLine('d2 d2 #a2 c3', '11.18.1.11.158.5'), drum: 'k.hks.h.k.hks.ss',
  },
  dock: {
    bpm: 126,
    lead: parseLine('e4 - . e5 - . b4 - d5 - b4 a4 b4 - . . ' + 'g4 - . g5 - . d5 - e5 - d5 b4 a4 - . . ' + 'e4 - . e5 - . b4 - d5 - e5 #f5 g5 - . . ' + '#f5 - e5 - #d5 - b4 - #d5 - #f5 - b5 - - .'),
    bass: bassLine('e2 g2 e2 b2', '1.11..811.11.5.8'), drum: 'k..hs..kk.khs.h.',
  },
  school: {
    bpm: 170,
    lead: parseLine('a4 b4 c5 e5 - c5 e5 - a5 - g5 - e5 - . . ' + 'f5 - e5 - d5 - c5 - d5 - e5 - b4 - . . ' + 'a4 b4 c5 e5 - c5 e5 - a5 - b5 - c6 - . . ' + 'b5 - a5 - #g5 - e5 - #g5 - b5 - e5 - . . ' + 'c6 - - b5 a5 - g5 - a5 - - - e5 - . . ' + 'a5 - - g5 f5 - e5 - f5 - - - c5 - . . ' + 'd5 - f5 - a5 - f5 - e5 - g5 - c6 - g5 - ' + 'b5 - - - #g5 - - - e5 - - - . . . .'),
    bass: bassLine('a2 d3 a2 e2 a2 f2 d3 e2', '1.811.8.1.811.85'), drum: 'k.hhs.hkk.hhs.sh',
  },
  boss: {
    bpm: 178,
    lead: parseLine('e5 e5 . e5 f5 e5 . d5 e5 . . b4 c5 b4 . . ' + 'e5 e5 . e5 f5 e5 . g5 #g5 - - - b5 - . . ' + 'a5 a5 . a5 c6 a5 . g5 a5 . . e5 f5 e5 . . ' + 'f5 - e5 - #d5 - e5 - b4 - #d5 - #f5 - a5 -'),
    bass: bassLine('e2 e2 a2 b2', '1111811111118151'), drum: 'k.k.s.k.k.k.s.ss',
  },
  shop: {
    bpm: 112,
    lead: parseLine('g5 . e5 . c5 . e5 . a5 . g5 . e5 - . . ' + 'f5 . d5 . b4 . d5 . g5 . f5 . e5 - . .'),
    bass: bassLine('c3 g2', '1...5...8...5...'), drum: 'k...h...s...h.h.',
  },
  ending: {
    bpm: 104,
    lead: parseLine('c5 - - e5 g5 - - - a5 - g5 - e5 - - - ' + 'f5 - - a5 c6 - - - b5 - a5 - g5 - - - ' + 'a5 - - g5 e5 - - - f5 - e5 - d5 - - - ' + 'e5 - d5 - c5 - b4 - c5 - - - - - . .'),
    bass: bassLine('c3 f2 a2 g2', '1...5...8...5...'), drum: 'k...h...s...h...',
  },
};

const Sound = {
  ctx: null, song: null, pos: 0, next: 0, vol: store.get('vol', { bgm: 6, se: 8 }),
  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createDynamicsCompressor(); this.master.connect(this.ctx.destination);
    this.bgm = this.ctx.createGain(); this.se = this.ctx.createGain();
    this.bgm.connect(this.master); this.se.connect(this.master); this.applyVol();
    const len = this.ctx.sampleRate; this.noise = this.ctx.createBuffer(1, len, len);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const wake = () => this.wake();
    addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    setInterval(() => this.schedule(), 40);
  },
  wake() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
  get muted() { return !this.ctx || this.ctx.state !== 'running'; },
  applyVol() { if (this.ctx) { this.bgm.gain.value = (this.vol.bgm / 10) ** 1.5 * 0.5; this.se.gain.value = (this.vol.se / 10) ** 1.5 * 0.8; } store.set('vol', this.vol); },
  play(name) { if (this.song === name) return; this.song = name; this.pos = 0; this.next = 0; },
  tone(out, type, f, t, len, vol, slide) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + len);
    g.gain.setValueAtTime(vol, t); g.gain.setValueAtTime(vol, t + len * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.01);
  },
  hiss(out, t, len, vol, cut, type = 'lowpass') {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.value = cut;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5, len + 0.02);
  },
  schedule() {
    if (this.muted || !this.song) return;
    const s = SONGS[this.song], step = 60 / s.bpm / 4, now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.03;
    while (this.next < now + 0.15) {
      const t = this.next, i = this.pos, L = s.lead[i % s.lead.length], B = s.bass[i % s.bass.length], D = s.drum[i % s.drum.length];
      if (L) { this.tone(this.bgm, 'square', freq(L.n), t, step * L.len * 0.92, 0.16); this.tone(this.bgm, 'square', freq(L.n) * 1.005, t + step * 1.5, step * L.len * 0.8, 0.045); }
      if (B) this.tone(this.bgm, 'triangle', freq(B.n), t, step * 0.95, 0.42);
      if (D === 'k') this.tone(this.bgm, 'sine', 150, t, 0.11, 0.6, 40);
      if (D === 's') this.hiss(this.bgm, t, 0.12, 0.35, 1800, 'highpass');
      if (D === 'h') this.hiss(this.bgm, t, 0.035, 0.16, 7000, 'highpass');
      this.pos++; this.next += step;
    }
  },
  fx(name) {
    if (this.muted) return;
    const t = this.ctx.currentTime, o = this.se;
    switch (name) {
      case 'hit': this.hiss(o, t, 0.09, 0.8, 1400); this.tone(o, 'square', 210, t, 0.07, 0.25, 70); break;
      case 'heavy': this.hiss(o, t, 0.2, 1, 900); this.tone(o, 'square', 170, t, 0.18, 0.4, 35); break;
      case 'swing': this.hiss(o, t, 0.07, 0.16, 2600, 'bandpass'); break;
      case 'guard': this.tone(o, 'square', 900, t, 0.05, 0.14, 500); this.hiss(o, t, 0.05, 0.3, 3000, 'highpass'); break;
      case 'just': this.tone(o, 'square', 1300, t, 0.07, 0.2); this.tone(o, 'square', 1950, t + 0.06, 0.18, 0.2); break;
      case 'jump': this.tone(o, 'square', 260, t, 0.13, 0.14, 620); break;
      case 'land': this.hiss(o, t, 0.12, 0.6, 400); this.tone(o, 'sine', 110, t, 0.12, 0.5, 40); break;
      case 'coin': this.tone(o, 'square', 988, t, 0.06, 0.13); this.tone(o, 'square', 1319, t + 0.06, 0.16, 0.13); break;
      case 'grab': this.tone(o, 'triangle', 330, t, 0.08, 0.4, 500); break;
      case 'throw': this.hiss(o, t, 0.18, 0.3, 1500, 'bandpass'); this.tone(o, 'square', 500, t, 0.18, 0.12, 180); break;
      case 'crash': this.hiss(o, t, 0.35, 0.9, 2400); this.tone(o, 'square', 120, t, 0.2, 0.3, 45); break;
      case 'ko': this.tone(o, 'square', 700, t, 0.45, 0.2, 90); break;
      case 'special': [440, 660, 880, 1320].forEach((f, i) => this.tone(o, 'square', f, t + i * 0.035, 0.08, 0.16)); break;
      case 'cursor': this.tone(o, 'square', 660, t, 0.04, 0.12); break;
      case 'ok': this.tone(o, 'square', 660, t, 0.05, 0.14); this.tone(o, 'square', 990, t + 0.05, 0.1, 0.14); break;
      case 'no': this.tone(o, 'square', 180, t, 0.15, 0.2, 120); break;
      case 'eat': [523, 659, 784, 1047].forEach((f, i) => this.tone(o, 'triangle', f, t + i * 0.08, 0.1, 0.45)); break;
      case 'clear': [523, 523, 523, 698, 880, 784, 880, 1047].forEach((f, i) => this.tone(o, 'square', f, t + i * 0.13, i === 7 ? 0.6 : 0.11, 0.2)); break;
      case 'over': [440, 392, 349, 294, 220].forEach((f, i) => this.tone(o, 'square', f, t + i * 0.22, 0.24, 0.2)); break;
      case 'text': this.tone(o, 'square', 520, t, 0.02, 0.06); break;
    }
  },
};
