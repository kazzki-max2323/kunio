// ドット絵はすべてコードで描く。64x64のピクセルバッファにパーツを描き、輪郭を付けてキャッシュする。
const S = 64, OX = 30, OY = 56;
const hex = h => h.length === 4 ? [...h.slice(1)].map(v => parseInt(v + v, 16)) : [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (h, f) => '#' + hex(h).map(v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))).toString(16).padStart(2, '0')).join('');
const INK = '#1a1020';

class Px {
  constructor(n = S) { this.n = n; this.d = new Array(n * n).fill(null); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.n && y < this.n) this.d[y * this.n + x] = c; }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  // 太さwの線(手足用)
  limb(x0, y0, x1, y1, w, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + (x1 - x0) * i / n - w / 2), Math.round(y0 + (y1 - y0) * i / n - w / 2), w, w, c);
  }
  // 行ごとの幅で塊を描く
  blob(cx, y, widths, c) { widths.forEach((w, j) => this.rect(cx - Math.floor(w / 2), y + j, w, 1, c)); }
  outline(c = INK) {
    const n = this.n, o = this.d.slice();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (this.d[y * n + x]) continue;
      if ((x && this.d[y * n + x - 1]) || (x < n - 1 && this.d[y * n + x + 1]) || (y && this.d[(y - 1) * n + x]) || (y < n - 1 && this.d[(y + 1) * n + x])) o[y * n + x] = c;
    }
    this.d = o; return this;
  }
  over(p) { p.d.forEach((c, i) => { if (c) this.d[i] = c; }); return this; }
  rot(q) { // 90度単位の回転(体の中心まわり)
    const n = this.n, o = new Array(n * n).fill(null), cx = OX, cy = OY - 18;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const c = this.d[y * n + x]; if (!c) continue;
      let dx = x - cx, dy = y - cy;
      for (let i = 0; i < q; i++) [dx, dy] = [dy, -dx]; // 反時計回り: 後ろに倒れる
      const X = cx + dx, Y = cy + dy; if (X >= 0 && Y >= 0 && X < n && Y < n) o[Y * n + X] = c;
    }
    this.d = o; return this;
  }
  canvas(flash) {
    const c = document.createElement('canvas'); c.width = c.height = this.n;
    const g = c.getContext('2d'), im = g.createImageData(this.n, this.n);
    this.d.forEach((h, i) => { if (h) { const v = flash ? [255, 255, 255] : hex(h); im.data.set([v[0], v[1], v[2], 255], i * 4); } });
    g.putImageData(im, 0, 0); return c;
  }
}

// ポーズ: b=体のずれ[x,y], l=前傾, h=頭のずれ, bf/ff=奥足/手前足, bh/fh=奥手/手前手, f=表情, q=回転
const P = {
  idle0: { fh: [7, -15], bh: [9, -17], ff: [-4, 0], bf: [4, 0] },
  idle1: { b: [0, 1], fh: [7, -14], bh: [9, -16], ff: [-4, 0], bf: [4, 0] },
  walk0: { fh: [6, -13], bh: [-5, -13], ff: [-7, -1], bf: [6, 0] },
  walk1: { b: [0, -1], fh: [2, -12], bh: [1, -13], ff: [-2, -3], bf: [2, 0] },
  walk2: { fh: [-6, -13], bh: [7, -14], ff: [6, 0], bf: [-7, -1] },
  walk3: { b: [0, -1], fh: [0, -12], bh: [2, -13], ff: [2, 0], bf: [-2, -3] },
  run0: { l: 4, fh: [10, -17], bh: [-7, -17], ff: [-11, -5], bf: [9, -1], f: 'grit' },
  run1: { l: 4, b: [0, -2], fh: [3, -15], bh: [2, -15], ff: [-3, -6], bf: [3, 0], f: 'grit' },
  run2: { l: 4, fh: [-7, -17], bh: [11, -18], ff: [9, -1], bf: [-11, -5], f: 'grit' },
  run3: { l: 4, b: [0, -2], fh: [2, -15], bh: [4, -15], ff: [3, 0], bf: [-3, -6], f: 'grit' },
  wind: { l: -2, fh: [-8, -19], bh: [7, -17], ff: [-5, 0], bf: [5, 0], f: 'grit' },
  jab: { l: 3, bh: [19, -20], fh: [-3, -16], ff: [-6, 0], bf: [7, 0], f: 'grit' },
  jab2: { l: 4, fh: [20, -20], bh: [-2, -17], ff: [-7, 0], bf: [8, 0], f: 'grit' },
  upper: { l: 2, b: [0, -2], fh: [13, -36], bh: [-4, -14], ff: [-5, 0], bf: [6, -2], f: 'shout' },
  crouch: { l: 3, b: [0, 4], fh: [1, -9], bh: [8, -14], ff: [-6, 0], bf: [7, 0], f: 'grit' },
  kick: { l: -4, fh: [-8, -17], bh: [5, -20], ff: [20, -15], bf: [0, 0], f: 'grit' },
  kick2: { l: -6, fh: [-10, -16], bh: [3, -21], ff: [19, -25], bf: [0, 0], f: 'shout' },
  low: { l: -1, fh: [-7, -19], bh: [8, -19], ff: [14, -2], bf: [-2, 0], f: 'grit' },
  tackle: { l: 8, fh: [13, -17], bh: [14, -14], ff: [-10, -2], bf: [5, 0], f: 'shout' },
  jump: { fh: [9, -23], bh: [-8, -23], ff: [-4, -6], bf: [5, -4] },
  fall: { fh: [10, -26], bh: [-9, -26], ff: [-5, -2], bf: [4, -5] },
  jpunch: { l: 4, fh: [18, -15], bh: [-4, -20], ff: [-7, -5], bf: [3, -6], f: 'grit' },
  jkick: { l: -5, fh: [-9, -20], bh: [4, -23], ff: [19, -6], bf: [2, -7], f: 'shout' },
  hurt: { l: -4, h: [-2, 0], fh: [-3, -11], bh: [8, -23], ff: [-3, 0], bf: [6, 0], f: 'ouch' },
  hurt2: { l: 5, b: [0, 2], h: [2, 2], fh: [8, -9], bh: [5, -10], ff: [-6, 0], bf: [3, 0], f: 'ouch' },
  fly: { l: -5, fh: [8, -28], bh: [5, -30], ff: [9, -5], bf: [11, -8], f: 'ouch', q: 1 },
  down: { fh: [8, -24], bh: [8, -13], ff: [-2, 0], bf: [3, 0], f: 'ko', q: 1 },
  getup: { l: 5, b: [0, 6], h: [1, 1], fh: [9, -4], bh: [11, -5], ff: [-6, 0], bf: [6, 0], f: 'grit' },
  guard: { l: -2, b: [0, 1], fh: [6, -24], bh: [8, -21], ff: [-5, 0], bf: [5, 0], f: 'grit' },
  hold0: { fh: [7, -37], bh: [-6, -37], ff: [-4, 0], bf: [4, 0], f: 'grit' },
  hold1: { fh: [7, -36], bh: [-6, -36], ff: [-7, -1], bf: [6, 0], f: 'grit' },
  hold2: { fh: [7, -37], bh: [-6, -37], ff: [6, 0], bf: [-6, -1], f: 'grit' },
  toss: { l: 6, fh: [17, -22], bh: [15, -24], ff: [-7, 0], bf: [8, 0], f: 'shout' },
  swing0: { l: -3, fh: [-7, -31], bh: [4, -26], ff: [-5, 0], bf: [5, 0], f: 'grit' },
  swing1: { l: 5, fh: [16, -17], bh: [6, -14], ff: [-7, 0], bf: [8, 0], f: 'shout' },
  pick: { l: 6, b: [0, 6], fh: [10, -4], bh: [7, -4], ff: [-5, 0], bf: [6, 0] },
  spin0: { b: [0, -3], fh: [-11, -20], bh: [10, -22], ff: [19, -14], bf: [-1, -3], f: 'shout' },
  spin1: { b: [0, -3], fh: [4, -20], bh: [-4, -21], ff: [2, -9], bf: [-1, -3], f: 'shout' },
  dive: { l: 3, fh: [-8, -28], bh: [-4, -30], ff: [9, -1], bf: [6, -2], f: 'shout' },
  slam: { l: 7, b: [0, 5], fh: [14, -3], bh: [12, -5], ff: [-7, 0], bf: [7, 0], f: 'shout' },
  win: { fh: [9, -37], bh: [-7, -13], ff: [-4, 0], bf: [4, 0], f: 'grin' },
  tumble1: { b: [0, 4], h: [0, 5], fh: [6, -12], bh: [7, -11], ff: [3, -6], bf: [5, -6], f: 'grit', q: 1 },
  tumble2: { b: [0, 4], h: [0, 5], fh: [6, -12], bh: [7, -11], ff: [3, -6], bf: [5, -6], f: 'grit', q: 2 },
  tumble3: { b: [0, 4], h: [0, 5], fh: [6, -12], bh: [7, -11], ff: [3, -6], bf: [5, -6], f: 'grit', q: 3 },
  tumble0: { b: [0, 4], h: [0, 5], fh: [6, -12], bh: [7, -11], ff: [3, -6], bf: [5, -6], f: 'grit' },
};

const SKIN = '#f4bd8a', TAN = '#d8935c', PALE = '#fbd6b0';
// 見た目。hs=髪型, style=服(gakuran/jacket/sailor/tank/coat), big=体格
const LOOKS = {
  kenta: { skin: SKIN, hair: '#2a1c38', hs: 'pomp', top: '#2f4fc0', inner: '#f03c34', pants: '#24398c', shoe: '#f5f0e6', style: 'open' },
  daigo: { skin: SKIN, hair: '#f2c230', hs: 'spike', top: '#1f9a62', inner: '#fff4dc', pants: '#17694a', shoe: '#e8532c', style: 'open' },
  thug: { skin: SKIN, hair: '#3a2a22', hs: 'buzz', top: '#4a4652', inner: '#fff', pants: '#3a3742', shoe: '#8a4b2c', style: 'gakuran' },
  punk: { skin: TAN, hair: '#e24a8a', hs: 'mohawk', top: '#6b3a8c', inner: '#f0d040', pants: '#4a4a62', shoe: '#222034', style: 'open' },
  sukeban: { skin: PALE, hair: '#b5522a', hs: 'long', top: '#f2f0fa', inner: '#d8354a', pants: '#3b3f86', shoe: '#6a3a2a', style: 'sailor' },
  batter: { skin: TAN, hair: '#1f2f6a', hs: 'cap', top: '#f0ead8', inner: '#c8342c', pants: '#e2dcc8', shoe: '#2a2a3a', style: 'jersey' },
  heavy: { skin: TAN, hair: '#2a2020', hs: 'bald', top: '#d06a2a', inner: '#8a3a1a', pants: '#5a4030', shoe: '#2a2020', style: 'tank', big: 1 },
  mask: { skin: PALE, hair: '#5a6a7a', hs: 'spike', top: '#9a2436', inner: '#ddd', pants: '#6a1a2a', shoe: '#ddd', style: 'gakuran', mask: 1 },
  elite: { skin: PALE, hair: '#6a4a2a', hs: 'part', top: '#f4f4fa', inner: '#d0a030', pants: '#e0e0ec', shoe: '#5a3a2a', style: 'gakuran' },
  gonzo: { skin: TAN, hair: '#1c1420', hs: 'flat', top: '#e8b830', inner: '#8a2a1a', pants: '#3a3550', shoe: '#1c1420', style: 'tank', big: 1, scar: 1 },
  hayate: { skin: PALE, hair: '#e8eef8', hs: 'pony', top: '#1aa6b8', inner: '#f8f8f8', pants: '#0f5f78', shoe: '#f8e060', style: 'open', mask: 1 },
  aka: { skin: '#e0785a', hair: '#7a1420', hs: 'mohawk', top: '#c02030', inner: '#f0d040', pants: '#4a1020', shoe: '#1c1420', style: 'open', big: 1 },
  ao: { skin: '#a8b8d8', hair: '#142a7a', hs: 'mohawk', top: '#2048c0', inner: '#f0d040', pants: '#101f4a', shoe: '#1c1420', style: 'open', big: 1 },
  reiji: { skin: PALE, hair: '#d8c8f0', hs: 'long', top: '#f8f4ff', inner: '#7a2ac0', pants: '#e4dcf4', shoe: '#7a2ac0', style: 'coat', glasses: 1 },
  oldlady: { skin: SKIN, hair: '#c8c0cc', hs: 'bun', top: '#8a5aa0', inner: '#fff', pants: '#f0e8d8', shoe: '#7a4a2a', style: 'gakuran' },
};

function drawHead(p, L, cx, cy, face) {
  const sk = L.skin, sd = shade(sk, -0.2), hr = L.hair, hl = shade(hr, 0.3), hd = shade(hr, -0.3);
  const R = (x, y, w, h, c) => p.rect(cx + x, cy + y, w, h, c);
  if (L.hs === 'long') { R(-9, -5, 8, 17, hr); R(-9, 6, 2, 6, hd); }
  if (L.hs === 'pony') { R(-13, -5, 6, 4, hr); R(-15, -2, 5, 9, hr); R(-14, 5, 3, 5, hd); }
  p.blob(cx, cy - 7, [9, 11, 13, 13, 15, 15, 15, 15, 15, 15, 13, 13, 11, 7], sk);
  R(-7, 1, 2, 4, sd); R(-3, 6, 7, 1, sd);
  // 耳
  R(-5, 0, 3, 4, sk); R(-4, 1, 1, 2, sd);
  // 髪
  const cap = (n, back = 4) => { p.blob(cx, cy - 8, [9, 11, 13, 15].slice(0, n), hr); R(-7, -5, 3, back + 3, hr); R(-7, -4 + back, 1, 2, hd); };
  switch (L.hs) {
    case 'pomp': cap(4, 5); R(-6, -10, 13, 4, hr); R(1, -12, 10, 6, hr); R(9, -10, 4, 4, hr); R(3, -11, 7, 1, hl); R(-4, -9, 5, 1, hl); R(2, -6, 8, 1, hd); R(-4, -2, 2, 3, hr); break;
    case 'spike': cap(4); for (const [x, y] of [[-8, -8], [-5, -11], [-1, -12], [3, -11], [6, -8]]) { R(x, y, 3, 5, hr); R(x + 1, y - 1, 1, 1, hr); } R(-4, -8, 7, 1, hl); R(4, -5, 2, 2, hr); break;
    case 'buzz': cap(3, 3); R(-4, -7, 6, 1, hl); break;
    case 'mohawk': R(-7, -3, 2, 3, sd); R(-6, -12, 11, 5, hr); R(-8, -9, 4, 6, hr); R(-4, -11, 7, 1, hl); R(4, -9, 2, 3, hd); break;
    case 'bald': R(0, -6, 4, 1, shade(sk, 0.5)); R(-7, -1, 1, 2, sd); break;
    case 'flat': R(-7, -12, 15, 7, hr); R(-7, -5, 3, 7, hr); R(-6, -12, 13, 1, hl); break;
    case 'long': cap(4, 9); R(-7, -9, 14, 3, hr); R(3, -6, 5, 3, hr); R(-4, -8, 7, 1, hl); break;
    case 'pony': cap(4); R(-7, -9, 13, 3, hr); R(2, -6, 6, 2, hr); R(-8, -5, 2, 4, '#e8483a'); R(-4, -8, 6, 1, hl); break;
    case 'part': cap(4); R(-7, -9, 14, 3, hr); R(2, -6, 6, 2, hr); R(-3, -8, 6, 1, hl); break;
    case 'bun': cap(4); R(-10, -11, 7, 6, hr); R(-9, -10, 3, 1, hl); break;
    case 'cap': cap(4, 3); R(-7, -10, 14, 6, hr); R(6, -6, 7, 2, hd); R(1, -9, 3, 3, '#fff'); R(-6, -10, 6, 1, hl); break;
  }
  // 顔
  const W = '#ffffff', B = INK;
  if (face === 'ouch') { // びっくり目
    R(-1, -3, 4, 6, W); R(4, -3, 4, 6, W); R(1, 0, 1, 1, B); R(5, 0, 1, 1, B); R(2, 4, 4, 3, '#8a1c2a'); R(3, 5, 2, 1, '#f08080');
  } else if (face === 'ko') { // ×目
    for (const x of [-1, 4]) for (let i = 0; i < 3; i++) { R(x + i, -1 + i, 1, 1, B); R(x + 2 - i, -1 + i, 1, 1, B); }
    R(2, 5, 4, 1, '#8a1c2a');
  } else {
    R(-1, -1, 3, 4, W); R(5, -1, 2, 4, W); R(0, 0, 2, 3, B); R(5, 0, 2, 3, B);
    if (face === 'grin') { R(-1, -3, 3, 1, B); R(5, -3, 2, 1, B); } else { R(-2, -3, 2, 1, B); R(0, -2, 3, 1, B); R(5, -2, 1, 1, B); R(6, -3, 2, 1, B); }
    if (face === 'grit') { R(2, 4, 5, 2, W); R(3, 4, 1, 2, '#9a98a8'); R(5, 4, 1, 2, '#9a98a8'); }
    else if (face === 'shout' || face === 'grin') { R(2, 4, 5, 3, '#8a1c2a'); R(2, 4, 5, 1, W); }
    else R(3, 5, 3, 1, '#9a4a3a');
  }
  if (L.mask) { R(0, 3, 8, 4, '#f4f4f8'); R(0, 6, 7, 1, '#c8c8d8'); R(-3, 3, 3, 1, '#c8c8d8'); }
  if (L.glasses) { R(-2, -2, 5, 1, '#5a4a6a'); R(4, -2, 4, 1, '#5a4a6a'); R(-2, 3, 5, 1, '#5a4a6a'); R(4, 3, 4, 1, '#5a4a6a'); R(3, -1, 1, 1, '#5a4a6a'); R(-1, -1, 1, 1, '#c8e8ff'); R(6, -1, 1, 1, '#c8e8ff'); }
  if (L.scar) { R(4, -7, 1, 5, '#a04030'); R(3, -5, 3, 1, '#a04030'); }
}

function drawBody(L, pose) {
  const big = L.big ? 1 : 0, out = new Px();
  const [bx, by] = pose.b || [0, 0], ln = pose.l || 0, [hx, hy] = pose.h || [0, 0];
  const hipX = OX + bx, hipY = OY - 10 + by - big * 2, shX = hipX + ln, shY = hipY - 10 - big * 3;
  const tw = 11 + big * 6, lw = 5 + big, aw = 4 + big * 2;
  const pc = L.pants, pd = shade(pc, -0.25), tc = L.top, td = shade(tc, -0.25), tl = shade(tc, 0.22);
  const sleeve = L.style === 'tank' ? L.skin : tc, sleeveD = L.style === 'tank' ? shade(L.skin, -0.2) : td;
  const layer = f => { const p = new Px(); f(p); out.over(p.outline()); };
  const leg = (foot, dx, c, back) => layer(p => {
    const fx = OX + foot[0] + (foot[0] > 0 ? big : -big), fy = OY + foot[1], kx = (hipX + dx + fx) / 2 + 1, ky = (hipY + fy) / 2;
    const thigh = L.style === 'sailor' ? L.skin : c;
    p.limb(hipX + dx, hipY, kx, ky, lw, L.style === 'sailor' ? shade(L.skin, back ? -0.2 : 0) : thigh); p.limb(kx, ky, fx, fy - 4, lw - (L.style === 'sailor' ? 1 : 0), L.style === 'sailor' ? shade(L.skin, back ? -0.2 : 0) : thigh);
    if (L.style === 'sailor') p.rect(fx - 2, fy - 5, 4, 3, '#fff');
    const sc = back ? shade(L.shoe, -0.25) : L.shoe; p.rect(fx - 3, fy - 3, 7, 3, sc); p.rect(fx - 3, fy - 1, 8, 1, shade(sc, -0.35));
  });
  const arm = (hand, dx, c, back) => layer(p => {
    const ax = shX + dx, ay = shY + 2, X = hipX - bx + hand[0] + (hand[0] > 0 ? big * 3 : -big * 2), Y = OY + hand[1] - big * 4 + (hand[1] < -30 ? -big * 3 : 0);
    const mx = (ax + X) / 2 - (Math.abs(X - ax) < 9 ? 2 : 0), my = (ay + Y) / 2 + (Math.abs(X - ax) < 9 ? 2 : 0);
    p.limb(ax, ay, mx, my, aw, c); p.limb(mx, my, X, Y, aw, c);
    const sk = back ? shade(L.skin, -0.12) : L.skin; p.rect(Math.round(X) - 2 - big, Math.round(Y) - 2 - big, 5 + big * 2, 5 + big, sk); p.rect(Math.round(X) - 1, Math.round(Y) + 2, 3, 1, shade(sk, -0.25));
  });
  arm(pose.bh, 3, sleeveD, true);
  leg(pose.bf, 2, pd, true);
  leg(pose.ff, -2, pc, false);
  layer(p => { // 胴
    const h = hipY - shY + 4;
    for (let j = 0; j < h; j++) {
      const x = Math.round(shX + (hipX - shX) * j / h - tw / 2), y = shY - 1 + j, w = tw;
      p.rect(x, y, w, 1, j < 1 ? tl : tc); p.rect(x, y, 2, 1, td);
      if (L.style === 'open' || L.style === 'coat') { p.rect(x + tw - 6, y, 4, 1, L.inner); p.rect(x + tw - 7, y, 1, 1, tl); }
      if (L.style === 'gakuran') { if (j % 3 === 1) p.set(x + tw - 4, y, '#f0c840'); if (j === 0) p.rect(x + 3, y, tw - 4, 1, L.inner); }
      if (L.style === 'jersey') { if (j === 3 || j === 4) p.rect(x + 3, y, tw - 4, 1, L.inner); }
      if (L.style === 'tank' && j < 4) { p.rect(x, y, 2, 1, L.skin); p.rect(x + tw - 3 - j % 2, y, 3 + j % 2, 1, L.skin); }
      if (L.style === 'sailor') { if (j < 3) p.rect(x + 2, y, tw - 3, 1, L.pants); if (j === 3 || j === 4) p.rect(x + tw - 5, y, 3, 1, L.inner); }
    }
    if (L.style === 'sailor') for (let j = 0; j < 7; j++) { const w = tw + Math.floor(j * 0.9); p.rect(hipX - Math.floor(w / 2), hipY + 1 + j, w, 1, j % 7 === 6 ? pd : pc); for (let i = 2; i < w; i += 3) p.set(hipX - Math.floor(w / 2) + i, hipY + 1 + j, pd); }
    else if (L.style === 'coat') for (let j = 0; j < 8; j++) { p.rect(hipX - 8 - Math.floor(j / 3), hipY + 2 + j, 9, 1, j === 7 ? L.inner : td); }
    else p.rect(hipX - Math.floor(tw / 2), hipY + 2, tw, 2, L.style === 'tank' || L.style === 'jersey' ? INK : pd);
  });
  layer(p => drawHead(p, L, Math.round(shX + hx + 1), Math.round(shY - 6 + hy), pose.f));
  arm(pose.fh, -3, sleeve, false);
  if (pose.q) out.rot(pose.q);
  return out;
}

const spriteCache = new Map();
function sprite(look, pose, flash) {
  const k = look + '|' + pose + (flash ? '|w' : '');
  let c = spriteCache.get(k);
  if (!c) { c = drawBody(LOOKS[look], P[pose] || P.idle0).canvas(flash); spriteCache.set(k, c); }
  return c;
}
function drawSprite(g, look, pose, x, y, dir, flash) {
  const c = sprite(look, pose, flash);
  x = Math.round(x); y = Math.round(y);
  if (dir >= 0) g.drawImage(c, x - OX, y - OY);
  else { g.save(); g.translate(x, y); g.scale(-1, 1); g.drawImage(c, -OX, -OY); g.restore(); }
}
function portrait(look, face = '') {
  const k = 'face|' + look + face; let c = spriteCache.get(k);
  if (!c) { const p = new Px(40); drawHead(p, LOOKS[look], 19, 20, face); c = p.outline().canvas(); spriteCache.set(k, c); }
  return c;
}

// ---- 小物 ----
const ITEM_ART = {
  bat(p) { p.rect(4, 13, 6, 3, '#8a4a24'); p.rect(10, 12, 16, 4, '#c98a4a'); p.rect(11, 12, 14, 1, '#ecc080'); p.rect(9, 11, 1, 6, '#5a2a14'); },
  pipe(p) { p.rect(3, 13, 24, 3, '#8f9aa8'); p.rect(4, 13, 22, 1, '#d8e2ec'); p.rect(24, 11, 4, 7, '#6f7a88'); },
  stone(p) { p.blob(16, 12, [5, 8, 10, 10, 9, 6], '#9a94a0'); p.rect(13, 13, 4, 1, '#c8c4d0'); },
  trash(p) { p.rect(8, 9, 17, 18, '#5a8ac8'); p.rect(8, 9, 3, 18, '#3a62a0'); p.rect(21, 9, 2, 18, '#8ab4e8'); for (let i = 12; i < 21; i += 4) p.rect(i, 11, 1, 14, '#3a62a0'); p.rect(6, 6, 21, 4, '#7aa8e0'); p.rect(14, 4, 5, 2, '#3a62a0'); },
  crate(p) { p.rect(6, 8, 20, 19, '#c08a4a'); p.rect(6, 8, 20, 3, '#e0b070'); p.rect(6, 24, 20, 3, '#8a5a2a'); p.rect(6, 8, 3, 19, '#a87238'); p.rect(23, 8, 3, 19, '#8a5a2a'); for (let i = 0; i < 13; i++) p.rect(9 + i, 11 + i, 2, 1, '#8a5a2a'); },
  drum(p) { p.rect(7, 6, 18, 21, '#c84a34'); p.rect(7, 6, 3, 21, '#8e2c22'); p.rect(20, 6, 2, 21, '#ec8068'); p.rect(7, 12, 18, 1, '#8e2c22'); p.rect(7, 20, 18, 1, '#8e2c22'); p.rect(7, 5, 18, 2, '#e0705a'); },
  desk(p) { p.rect(4, 8, 24, 5, '#d8a860'); p.rect(4, 8, 24, 1, '#f4d090'); p.rect(6, 13, 20, 4, '#8a98a8'); p.rect(6, 17, 2, 10, '#8a98a8'); p.rect(24, 17, 2, 10, '#6a7888'); },
  onigiri(p) { p.blob(16, 16, [3, 6, 8, 10, 12, 13, 14, 14, 13], '#fbfbf4'); p.rect(13, 20, 7, 5, '#22382a'); },
  meat(p) { p.blob(14, 14, [7, 11, 13, 13, 13, 11, 7], '#c06a34'); p.rect(9, 16, 6, 1, '#f0b070'); p.rect(20, 18, 6, 2, '#fff'); p.rect(25, 16, 3, 3, '#fff'); p.rect(25, 19, 3, 3, '#fff'); },
  coin1(p) { p.blob(16, 19, [5, 7, 7, 7, 7, 5], '#e08a4a'); p.rect(15, 20, 2, 3, '#ffc890'); },
  coin2(p) { p.blob(16, 19, [5, 7, 7, 7, 7, 5], '#c8d0dc'); p.rect(15, 20, 2, 3, '#ffffff'); },
  coin3(p) { p.blob(16, 18, [5, 7, 9, 9, 9, 7, 5], '#f8c828'); p.rect(14, 20, 2, 3, '#fff4a0'); },
  pan(p) { p.blob(16, 16, [18, 22, 24, 24, 24, 22, 18], '#d08a3a'); p.rect(7, 17, 18, 3, '#8a4420'); for (let i = 7; i < 25; i += 3) p.rect(i, 16 + i % 2, 2, 2, '#c87038'); p.rect(14, 16, 4, 2, '#e8303a'); p.rect(7, 21, 18, 1, '#f0c070'); },
};
function itemSprite(kind) {
  const k = 'item|' + kind; let c = spriteCache.get(k);
  if (!c) { const p = new Px(32); ITEM_ART[kind](p); c = p.outline().canvas(); spriteCache.set(k, c); }
  return c;
}
