// ステージの背景(コードで描画)と、敵の配置・会話・店のデータ
const VW = 480, VH = 270, FLOOR_TOP = 166, FLOOR_BOT = 258;

function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; }
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function bands(g, w, y0, y1, cols) { // ディザつきの空グラデーション
  const n = cols.length, h = (y1 - y0) / n;
  cols.forEach((c, i) => {
    const y = Math.round(y0 + h * i); g.fillStyle = c; g.fillRect(0, y, w, Math.ceil(h) + 1);
    if (i) for (let j = 0; j < 4; j++) for (let x = (j % 2) * 2; x < w; x += 4) g.fillRect(x, y - 2 - j * 2, 2, 1);
  });
}
function text(g, s, x, y, c, size = 16, align = 'left') { g.font = size + 'px DotL, DotJ, monospace'; g.textAlign = align; g.textBaseline = 'top'; g.fillStyle = c; g.fillText(s, x, y); }
const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function cloud(g, x, y, c, s = 1) { for (const [a, b, w, h] of [[0, 8, 46, 6], [6, 3, 20, 7], [20, 0, 16, 9], [32, 5, 12, 6]]) box(g, x + a * s, y + b * s, w * s, h * s, c); }

function shopFront(g, x, w, o) {
  const top = o.top ?? 44, base = FLOOR_TOP - 6;
  box(g, x, top, w, base - top, o.wall); box(g, x, top, w, 3, shade(o.wall, 0.3)); box(g, x + w - 3, top, 3, base - top, shade(o.wall, -0.3));
  // 2階の窓
  for (let i = x + 12; i + 24 < x + w - 6; i += 34) {
    box(g, i - 1, top + 11, 26, 20, shade(o.wall, -0.45)); box(g, i, top + 12, 24, 18, o.lit && (i / 34 | 0) % 2 ? '#ffe08a' : '#4a6a90'); box(g, i, top + 12, 24, 3, '#ffffff55'); box(g, i + 11, top + 12, 2, 18, shade(o.wall, -0.45)); box(g, i - 2, top + 31, 28, 2, shade(o.wall, 0.4));
  }
  // 看板
  box(g, x + 4, top + 40, w - 8, 21, INK); box(g, x + 5, top + 41, w - 10, 19, o.sign); text(g, o.name, x + w / 2, top + 42, o.ink || '#fff', 16, 'center');
  // ひさし
  for (let i = 0; i < w - 4; i += 8) { const c = (i / 8) % 2 ? '#fff6e4' : o.awn; box(g, x + 2 + i, top + 63, Math.min(8, w - 4 - i), 10, c); box(g, x + 2 + i, top + 73, Math.min(8, w - 4 - i), 3, shade(c, -0.2)); }
  // 店内
  const iy = top + 76, ih = base - iy; box(g, x + 5, iy, w - 10, ih, o.door ? '#5a3a3a' : '#40304a');
  if (o.door) {
    box(g, x + 5, iy, w - 10, ih, '#ffd98a'); box(g, x + 5, iy, w - 10, 4, '#a86a3a');
    const dx = x + w / 2 - 14; box(g, dx, iy + 4, 28, ih - 4, '#6a3a2a'); box(g, dx + 2, iy + 6, 24, ih - 6, '#ffeeb8');
    for (let i = 0; i < 3; i++) { box(g, dx + 1 + i * 9, iy + 3, 8, 13, o.awn); box(g, dx + 4 + i * 9, iy + 7, 2, 4, '#fff'); }
    for (let i = x + 10; i < dx - 8; i += 9) { box(g, i, base - 16, 7, 5, '#e05a3a'); box(g, i, base - 10, 7, 9, '#a86a3a'); box(g, w + 2 * x - i - 8, base - 16, 7, 5, '#6aaa3a'); box(g, w + 2 * x - i - 8, base - 10, 7, 9, '#a86a3a'); }
  } else for (let y = iy; y < base; y += 4) { box(g, x + 5, y, w - 10, 3, shade(o.shut || '#9aa0b0', (y % 8 ? 0 : -0.08))); box(g, x + 5, y + 3, w - 10, 1, '#5a6070'); }
}
function pole(g, x) { box(g, x, 6, 6, FLOOR_TOP - 8, '#5a5060'); box(g, x, 6, 2, FLOOR_TOP - 8, '#8a8090'); box(g, x - 16, 14, 38, 3, '#4a4050'); box(g, x - 12, 24, 30, 3, '#4a4050'); box(g, x + 6, 32, 9, 14, '#7a7080'); }
function wires(g, w, step, y) { g.fillStyle = '#3a304088'; for (let x = 0; x < w; x++) { const t = (x % step) / step; g.fillRect(x, Math.round(y + 26 * t * (1 - t) * 1.6), 1, 1); } }
function floorTiles(g, w, a, b, line, r) {
  box(g, 0, FLOOR_TOP - 6, w, VH, a);
  for (let row = 0, y = FLOOR_TOP - 6; y < VH; row++) { const h = 8 + row * 2; g.fillStyle = line; g.fillRect(0, y, w, 1); const tw = 28 + row * 5; for (let x = (row % 2) * tw / 2; x < w; x += tw) { g.fillRect(Math.round(x), y, 1, h); if (r() < 0.22) box(g, Math.round(x) + 1, y + 1, Math.round(tw) - 1, h - 1, b); } y += h; }
}

const SCENERY = {
  town(g, w, far, fw, sky) {
    bands(sky, VW, 0, 170, ['#4a3a8a', '#7a4a9a', '#b85a94', '#e8747a', '#f89a64', '#ffc870', '#ffe49a']);
    box(sky, 330, 58, 44, 44, '#fff0b8'); box(sky, 324, 66, 56, 28, '#fff0b8'); box(sky, 338, 52, 28, 56, '#fff0b8');
    cloud(sky, 40, 40, '#f8a0a0'); cloud(sky, 190, 24, '#c87ab0', 1); cloud(sky, 400, 34, '#f8a0a0');
    const r = rng(7); for (let x = 0; x < fw;) { const bw = 26 + r() * 40 | 0, h = 40 + r() * 60 | 0; box(far, x, 160 - h, bw, h, r() < .5 ? '#7a4a80' : '#8a5488'); for (let i = 5; i < bw - 5; i += 7) for (let j = 6; j < h; j += 9) if (r() < .45) box(far, x + i, 160 - h + j, 3, 4, '#ffd080'); x += bw; }
    const shops = [['やおや', '#3a8a4a', '#d8b890'], ['ほんや', '#2a5aa8', '#c8a0a0'], ['さかなや', '#2a7ab0', '#b8c8c8'], ['ゲーセン', '#8a2aa0', '#a8a0c8'], ['せんとう', '#c84a3a', '#e0d0a8'], ['とこや', '#c03a5a', '#d0d8d8'], ['パンや', '#c87a2a', '#e8c8a0']];
    let x = 0, i = 0; while (x < w) { const s = shops[i % shops.length], bw = [104, 92, 116, 124][i % 4]; shopFront(g, x, bw, { name: s[0], sign: s[1], awn: s[1], wall: s[2], top: 40 + (i * 13) % 22, lit: 1 }); x += bw + (i % 3 === 2 ? 14 : 0); i++; }
    shopFront(g, 744, 124, { name: 'おふくろ', sign: '#b8322a', awn: '#d8442c', wall: '#e8c890', top: 36, lit: 1, door: 1 }); // はいれる店(shops の x=806)
    floorTiles(g, w, '#c89a88', '#d8ac94', '#a87a74', r);
    box(g, 0, FLOOR_TOP - 6, w, 3, '#e8c8a8'); box(g, 0, FLOOR_TOP - 3, w, 2, '#8a5a5a');
    for (let p = 210; p < w; p += 320) pole(g, p); wires(g, w, 320, 14); wires(g, w, 320, 24);
  },
  river(g, w, far, fw, sky) {
    bands(sky, VW, 0, 130, ['#3a8ae0', '#54a4ec', '#78bef4', '#a0d8f8', '#c8ecfa']);
    cloud(sky, 60, 22, '#fff', 1); cloud(sky, 240, 40, '#fff', 2); cloud(sky, 410, 16, '#f0f8ff');
    const r = rng(11); for (let x = 0; x < fw; x += 2) { const h = 22 + Math.sin(x / 60) * 12 + Math.sin(x / 23) * 5; box(far, x, 104 - h, 2, h, '#6aa0b8'); }
    for (let x = 0; x < fw;) { const bw = 14 + r() * 24 | 0, h = 8 + r() * 24 | 0; box(far, x, 106 - h, bw, h, r() < .5 ? '#a8bccc' : '#c0ccd8'); x += bw + (r() * 12 | 0); }
    box(far, 0, 104, fw, 6, '#4a8a4a'); box(far, 0, 110, fw, 60, '#3a86c8');
    for (let i = 0; i < fw / 3; i++) box(far, r() * fw | 0, 111 + r() * 44 | 0, 6 + r() * 12 | 0, 1, r() < .4 ? '#d8f4ff' : '#5aa8e0');
    // 鉄橋
    for (let x = 700; x < 1060; x += 60) { g.strokeStyle = '#b04438'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 78); g.lineTo(x + 30, 32); g.lineTo(x + 60, 78); g.stroke(); box(g, x, 78, 60, 12, '#c8584a'); box(g, x, 78, 60, 2, '#e88a78'); box(g, x, 88, 60, 4, '#7a2c28'); } box(g, 730, 30, 300, 5, '#c8584a');
    for (const x of [740, 1000]) { box(g, x, 92, 26, 66, '#a8a4b0'); box(g, x, 92, 6, 66, '#c8c4d0'); box(g, x + 21, 92, 5, 66, '#78748a'); }
    // 草の土手
    box(g, 0, 148, w, 20, '#4aa04a'); for (let x = 0; x < w; x += 3) box(g, x, 145 - (r() * 5 | 0), 2, 8, r() < .5 ? '#5ab850' : '#3a8a40');
    box(g, 0, FLOOR_TOP - 4, w, VH, '#d8b880'); for (let i = 0; i < w * 1.1; i++) { const y = FLOOR_TOP - 2 + r() * 104 | 0; box(g, r() * w | 0, y, 3 + r() * 5 | 0, 1, r() < .5 ? '#c4a068' : '#e8cc98'); }
    for (let i = 0; i < w / 9; i++) { const x = r() * w | 0, y = r() < .5 ? FLOOR_TOP - 3 + r() * 6 | 0 : 259 + r() * 8 | 0; box(g, x, y - 4, 1, 5, '#4a9a40'); box(g, x + 2, y - 6, 1, 7, '#6ac050'); box(g, x + 4, y - 3, 1, 4, '#4a9a40'); if (r() < .2) box(g, x + 1, y - 8, 3, 3, r() < .5 ? '#ffe04a' : '#fff'); }
    for (const x of [330, 1330]) { box(g, x, 92, 4, 70, '#8a5a34'); box(g, x + 60, 92, 4, 70, '#8a5a34'); box(g, x - 10, 86, 84, 40, INK); box(g, x - 9, 87, 82, 38, '#f8f4e4'); text(g, 'けんか', x + 32, 89, '#c82a2a', 16, 'center'); text(g, 'きんし', x + 32, 106, '#c82a2a', 16, 'center'); }
  },
  dock(g, w, far, fw, sky) {
    bands(sky, VW, 0, 160, ['#0c1030', '#141a44', '#1e2658', '#2c3470', '#444488']);
    const r = rng(23); for (let i = 0; i < 70; i++) box(sky, r() * VW | 0, r() * 100 | 0, 1, 1, r() < .3 ? '#fff' : '#8a94d0');
    sky.fillStyle = '#fff4c0'; sky.beginPath(); sky.arc(110, 44, 20, 0, 7); sky.fill(); box(sky, 100, 36, 6, 5, '#e8d890'); box(sky, 112, 48, 8, 6, '#e8d890');
    for (let x = 0; x < fw;) { const h = 24 + r() * 40 | 0, bw = 40 + r() * 50 | 0; box(far, x, 150 - h, bw, h, '#181a3c'); if (r() < .5) { box(far, x + 10, 150 - h - 50, 9, 50, '#181a3c'); box(far, x + 10, 150 - h - 50, 9, 3, '#e84848'); } for (let i = 0; i < 6; i++) box(far, x + r() * bw | 0, 152 - r() * h | 0, 2, 2, '#ffcc58'); x += bw; }
    const cols = ['#a8402c', '#2a6a8a', '#3a7a4a', '#b07a2a', '#6a4a8a'];
    let x = 0, i = 0; while (x < w) {
      if (i % 5 === 3) { box(g, x, 40, 150, 122, '#4a4a68'); for (let k = 0; k < 150; k += 6) box(g, x + k, 40, 2, 122, '#3c3c58'); box(g, x, 34, 150, 8, '#6a6a8a'); box(g, x + 30, 84, 90, 78, '#23233c'); for (let k = 88; k < 160; k += 6) box(g, x + 32, k, 86, 4, '#5a5a7a'); box(g, x + 45, 50, 60, 22, '#e8b830'); text(g, (i / 5 | 0) + 1 + 'ごうこ', x + 75, 53, INK, 16, 'center'); box(g, x + 70, 76, 10, 4, '#fff8c0'); x += 156; }
      else for (let lv = 0, m = 2 + (i % 2); lv < m; lv++) { const c = cols[(i * 2 + lv) % 5], y = 122 - lv * 40; box(g, x, y, 108, 40, c); box(g, x, y, 108, 2, shade(c, .35)); box(g, x, y + 37, 108, 3, shade(c, -.45)); for (let k = 4; k < 104; k += 6) box(g, x + k, y + 4, 2, 32, shade(c, -.25)); box(g, x + 105, y, 3, 40, shade(c, -.45)); if (lv === m - 1) x += 112; }
      i++;
    }
    floorTiles(g, w, '#4c4c64', '#54546e', '#3e3e54', r);
    for (let x = 0; x < w; x += 24) { box(g, x, FLOOR_TOP - 5, 12, 4, '#e8c030'); box(g, x + 12, FLOOR_TOP - 5, 12, 4, '#26263a'); }
    for (let x = 150; x < w; x += 330) { box(g, x, 24, 4, 138, '#8a8aa8'); box(g, x - 10, 20, 24, 6, '#aaaac8'); box(g, x - 7, 26, 18, 4, '#fff8c8'); g.fillStyle = '#fff4a81c'; g.beginPath(); g.moveTo(x - 7, 30); g.lineTo(x + 11, 30); g.lineTo(x + 74, 250); g.lineTo(x - 70, 250); g.fill(); }
  },
  school(g, w, far, fw, sky) {
    bands(sky, VW, 0, 160, ['#2a3a78', '#5a4a98', '#a05aa8', '#e07a98', '#f8a888', '#ffd0a0']);
    cloud(sky, 80, 30, '#c888c0', 2); cloud(sky, 340, 50, '#f8c0b0', 1);
    const r = rng(41); for (let x = 0; x < fw; x += 2) { const h = 34 + Math.sin(x / 70) * 16 + Math.sin(x / 19) * 4; box(far, x, 160 - h, 2, h, '#7a5a90'); }
    // 校舎
    for (let bx = 60; bx < w; bx += 560) {
      box(g, bx, 26, 430, 136, '#e8e0d8'); box(g, bx, 22, 430, 6, '#a8a0b0'); box(g, bx + 424, 26, 6, 136, '#b8aeb8');
      for (let f = 0; f < 3; f++) { for (let x = bx + 10; x < bx + 412; x += 30) { if (Math.abs(x - bx - 200) < 32) continue; box(g, x, 36 + f * 40, 24, 24, '#6a6480'); box(g, x + 1, 37 + f * 40, 22, 22, r() < .35 ? '#ffe090' : '#5a7ab0'); box(g, x + 11, 37 + f * 40, 2, 22, '#d8d4e0'); box(g, x + 1, 37 + f * 40, 22, 3, '#ffffff66'); } box(g, bx, 64 + f * 40, 430, 3, '#c8bcc0'); }
      box(g, bx + 172, 8, 62, 154, '#f4ece4'); box(g, bx + 228, 8, 6, 154, '#c4b8bc'); g.fillStyle = INK; g.beginPath(); g.arc(bx + 200, 34, 17, 0, 7); g.fill(); g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(bx + 200, 34, 15, 0, 7); g.fill(); box(g, bx + 199, 23, 2, 12, INK); box(g, bx + 200, 33, 9, 2, INK);
      box(g, bx + 178, 62, 46, 40, '#7a2ac0'); text(g, '白鷹', bx + 201, 65, '#fff', 16, 'center'); text(g, '学園', bx + 201, 83, '#fff', 16, 'center');
      box(g, bx + 180, 112, 42, 50, '#5a3a5a'); box(g, bx + 183, 115, 17, 47, '#a8c8e0'); box(g, bx + 202, 115, 17, 47, '#a8c8e0');
    }
    for (let x = 0; x < w; x += 10) { box(g, x, 142, 2, 20, '#5a8a6a'); } box(g, 0, 144, w, 2, '#5a8a6a');
    for (let x = 20; x < w; x += 280) { box(g, x + 26, 96, 9, 66, '#6a4038'); box(g, x + 26, 96, 3, 66, '#8a5a4a'); for (let i = 0; i < 90; i++) { const a = r() * 6.3, d = Math.sqrt(r()); box(g, x + 28 + Math.cos(a) * 36 * d | 0, 82 + Math.sin(a) * 26 * d | 0, 8, 6, ['#f8a8c8', '#ffc8dc', '#e888b0'][r() * 3 | 0]); } }
    box(g, 0, FLOOR_TOP - 5, w, VH, '#d0a890'); for (let i = 0; i < w; i++) box(g, r() * w | 0, FLOOR_TOP - 4 + r() * 106 | 0, 2 + r() * 5 | 0, 1, r() < .5 ? '#c09880' : '#e0bca4');
    for (let i = 0; i < w / 5; i++) box(g, r() * w | 0, FLOOR_TOP - 4 + r() * 104 | 0, 2, 1, '#ffd0e0');
    g.fillStyle = '#f8f0ec'; g.fillRect(0, 180, w, 2); g.fillRect(0, 244, w, 3); for (let x = 180; x < w; x += 420) for (let y = 182; y < 244; y++) g.fillRect(x - (y - 182) * .5 | 0, y, 3, 1);
  },
};
const sceneCache = {};
function scenery(key, w) {
  const k = key + w; if (sceneCache[k]) return sceneCache[k];
  const fw = Math.ceil(VW + w * 0.3);
  const [near, g] = mkCanvas(w, VH), [far, f] = mkCanvas(fw, VH), [sky, s] = mkCanvas(VW, VH);
  SCENERY[key](g, w, f, fw, s); return sceneCache[k] = { near, far, sky };
}

// 敵タイプ: hp, spd, 攻撃力, 攻撃の候補, aggro(攻めっ気 0-1), reward(お金)
const FOES = {
  thug: { name: 'ヤンキー', look: 'thug', hp: 34, spd: 0.8, pow: 0.75, moves: ['jab1', 'kick1'], aggro: 0.4, yen: 60 },
  punk: { name: 'モヒカン', look: 'punk', hp: 42, spd: 1.05, pow: 0.85, moves: ['jab1', 'kick2', 'dashK'], aggro: 0.55, yen: 90 },
  sukeban: { name: 'スケバン', look: 'sukeban', hp: 38, spd: 1.25, pow: 0.8, moves: ['jab1', 'jab1', 'kick2'], aggro: 0.6, guard: 0.35, yen: 100 },
  batter: { name: 'やきゅうぶ', look: 'batter', hp: 46, spd: 0.95, pow: 0.9, moves: ['kick1', 'dashP'], aggro: 0.5, arms: 1, carry: 'bat', yen: 120 },
  mask: { name: 'マスクばん', look: 'mask', hp: 54, spd: 1.2, pow: 1, moves: ['jab1', 'kick2', 'dashK'], aggro: 0.65, guard: 0.3, arms: 1, yen: 140 },
  heavy: { name: 'すもうぶ', look: 'heavy', hp: 95, spd: 0.6, pow: 1.3, moves: ['jab2', 'charge'], aggro: 0.5, armor: 26, yen: 220 },
  elite: { name: 'しんえいたい', look: 'elite', hp: 66, spd: 1.25, pow: 1.1, moves: ['jab1', 'kick2', 'dashP'], aggro: 0.7, guard: 0.5, yen: 180 },
  gonzo: { name: '鉄工のゴンゾウ', look: 'gonzo', hp: 230, spd: 0.75, pow: 1.3, moves: ['jab2', 'slam', 'charge'], aggro: 0.75, armor: 34, boss: 1, yen: 1200 },
  hayate: { name: '疾風のハヤテ', look: 'hayate', hp: 220, spd: 1.5, pow: 0.9, moves: ['jab1', 'dashK', 'whirl', 'dashK'], aggro: 0.7, guard: 0.2, armor: 24, boss: 1, yen: 1800 },
  aka: { name: '赤鬼のアカマツ', look: 'aka', hp: 230, spd: 0.95, pow: 1.35, moves: ['jab2', 'charge', 'slam'], aggro: 0.7, armor: 32, boss: 1, yen: 1300 },
  ao: { name: '青鬼のアオキ', look: 'ao', hp: 230, spd: 1.05, pow: 1.25, moves: ['jab2', 'whirl', 'kick2'], aggro: 0.7, armor: 30, boss: 1, yen: 1300 },
  reiji: { name: '生徒会長レイジ', look: 'reiji', hp: 360, spd: 1.5, pow: 1.15, moves: ['jab1', 'barrage', 'whirl', 'dashK', 'slam', 'step'], aggro: 0.85, guard: 0.4, armor: 32, boss: 1, yen: 5000 },
};
const TAUNT = {
  start: ['やんのかコラ！', 'カツアゲすっぞ！', 'なめんなよ！', 'ここは通さねえ', 'いてまうぞ！', 'ばんちょうだぁ？', 'かくごしな！'],
  ko: ['おぼえてろ…', 'かあちゃーん！', 'ぐはぁ…', 'つ、つよい…', 'しゅくだいが…', 'いいパンチだ…', 'もうしません…', 'ごめんなさい！', 'きょうは帰る…', 'はぶぅ！'],
};

// 店: kind=効果
const GOODS = {
  coffee: { n: 'コーヒー牛乳', yen: 120, d: 'たいりょく +30', hp: 30 },
  korokke: { n: 'あつあつコロッケ', yen: 260, d: 'たいりょく +60', hp: 60 },
  ramen: { n: 'チャーシューメン', yen: 520, d: 'たいりょく 全回復', hp: 999 },
  yakitori: { n: 'やきとり', yen: 450, d: 'パンチりょく +1', stat: 'punch' },
  crepe: { n: 'いちごクレープ', yen: 450, d: 'キックりょく +1', stat: 'kick' },
  katsu: { n: 'カツどん', yen: 700, d: '最大たいりょく +15', stat: 'tough' },
  drink: { n: 'げんきドリンク', yen: 600, d: 'すばやさ +1', stat: 'speed' },
  bookWhirl: { n: '本『せんぷうキック』', yen: 900, d: '移動しながら ひっさつ', move: 'whirl' },
  bookDive: { n: '本『いんせきダイブ』', yen: 1200, d: 'ジャンプ中に ひっさつ', move: 'dive' },
};

const STAGES = [
  {
    name: '夕焼け商店街', scene: 'town', song: 'town', w: 1900,
    intro: [['daigo', 'てえへんだケンタ！ 購買部の\n伝説の「やきそばパン」が ぜんぶ消えた！'], ['kenta', 'なにィ！？ オレの昼メシ…\nいや、みんなの昼メシが！'], ['daigo', '白鷹学園のやつらが 持ってったらしいぜ。\n商店街のほうへ逃げた！'], ['kenta', 'ゆるせねえ… 取り返しに行くぞ！']],
    waves: [
      { x: 540, foes: ['thug', 'thug'] }, { x: 880, foes: ['thug', 'punk', 'thug'] },
      { x: 1200, foes: ['punk', 'thug', 'sukeban', 'thug'] }, { x: 1540, foes: ['punk', 'punk', 'sukeban', 'thug'] },
      { x: 1900, foes: ['gonzo', 'thug'], boss: 1, talk: [['gonzo', 'ガハハ！ パンならもう ここにはねえよ。'], ['kenta', 'じゃあ どこにある！'], ['gonzo', 'オレに勝ったら 教えてやらあ！']] },
    ],
    outro: [['gonzo', 'ぐふっ… パンは河川敷の\nハヤテが 運んでった…'], ['kenta', 'ありがとよ。ちゃんと宿題やれよ！']],
    props: [['trash', 300, 176], ['bat', 520, 215], ['trash', 700, 180], ['stone', 900, 230], ['trash', 1090, 178], ['bat', 1330, 200], ['crate', 1480, 180], ['trash', 1620, 240], ['crate', 1790, 178]],
    shops: [{ x: 806, name: '定食屋「おふくろ」', goods: ['coffee', 'korokke', 'ramen', 'yakitori', 'crepe', 'katsu', 'bookWhirl'] }],
  },
  {
    name: '決闘の河川敷', scene: 'river', song: 'river', w: 2100,
    intro: [['kenta', '川の風が きもちいいぜ。'], ['daigo', 'のんきだな… ほら、もう囲まれてるぞ！']],
    waves: [
      { x: 600, foes: ['thug', 'punk', 'thug'] }, { x: 920, foes: ['batter', 'thug', 'batter'] },
      { x: 1240, foes: ['sukeban', 'sukeban', 'punk', 'thug'] }, { x: 1660, foes: ['heavy', 'batter', 'punk'] },
      { x: 2100, foes: ['hayate'], boss: 1, talk: [['hayate', '…遅い。パンは もう港だ。'], ['kenta', '足の速さが じまんらしいな。'], ['hayate', '風は つかめない。…来い。']] },
    ],
    outro: [['hayate', '…風が、やんだ。\n倉庫街の 鬼コンビに気をつけろ。'], ['kenta', 'おう。マスク、はずれてるぞ。']],
    props: [['stone', 250, 200], ['stone', 380, 240], ['crate', 600, 178], ['bat', 720, 230], ['drum', 950, 176], ['stone', 1130, 210], ['drum', 1300, 178], ['pipe', 1480, 225], ['crate', 1780, 176], ['drum', 1960, 240]],
    shops: [{ x: 1130, yatai: 1, name: '屋台「たこ八」', goods: ['coffee', 'korokke', 'ramen', 'yakitori', 'crepe', 'drink', 'katsu', 'bookWhirl', 'bookDive'] }],
  },
  {
    name: '真夜中の倉庫街', scene: 'dock', song: 'dock', w: 2200,
    intro: [['daigo', 'もう夜だぞ。門限だいじょうぶか？'], ['kenta', '…かあちゃんより 腹ペコのほうが こわい。']],
    waves: [
      { x: 600, foes: ['mask', 'punk', 'thug'] }, { x: 940, foes: ['heavy', 'mask', 'mask'] },
      { x: 1320, foes: ['sukeban', 'batter', 'mask', 'punk'] }, { x: 1760, foes: ['heavy', 'heavy', 'mask', 'sukeban'] },
      { x: 2200, foes: ['aka', 'ao'], boss: 1, talk: [['aka', 'オレが赤鬼！'], ['ao', 'ボクが青鬼！'], ['aka', 'ふたり あわせて…'], ['ao', '…なんだっけ？'], ['kenta', '決めてから 来い！']] },
    ],
    outro: [['aka', 'ま、負けた…'], ['ao', 'パンは会長が 学園で…'], ['kenta', '白鷹学園… 待ってろよ！']],
    props: [['drum', 260, 178], ['pipe', 420, 220], ['crate', 620, 176], ['crate', 660, 190], ['drum', 1000, 240], ['pipe', 1180, 200], ['drum', 1420, 176], ['crate', 1600, 230], ['drum', 1860, 178], ['pipe', 1950, 236], ['drum', 2100, 178]],
    shops: [{ x: 1080, yatai: 1, name: '屋台「夜なきラーメン」', goods: ['coffee', 'korokke', 'ramen', 'yakitori', 'crepe', 'drink', 'katsu', 'bookWhirl', 'bookDive'] }],
  },
  {
    name: '決戦！白鷹学園', scene: 'school', song: 'school', w: 2300,
    intro: [['daigo', '朝になっちまったな。ここが白鷹学園か。'], ['kenta', '校門のサクラが きれいだ。\n…よし、朝メシ前に かたづけるぞ！']],
    waves: [
      { x: 600, foes: ['elite', 'elite', 'thug'] }, { x: 940, foes: ['elite', 'mask', 'batter', 'sukeban'] },
      { x: 1400, foes: ['heavy', 'elite', 'elite', 'punk'] }, { x: 1860, foes: ['elite', 'elite', 'heavy', 'mask', 'sukeban'] },
      { x: 2300, foes: ['reiji'], boss: 1, talk: [['reiji', 'よく来たね。伝説のパンは\nこのボクに こそふさわしい。'], ['kenta', 'ひとりで 全部食う気か！'], ['reiji', 'フッ… 食べきれなくて 困っていた。'], ['kenta', 'なおさら 返せーーッ！！']] },
    ],
    outro: [['reiji', 'ボクの負けだ…。\nほんとうは だれかと 食べたかったんだ。'], ['kenta', 'なら 最初から そう言えよ。\nほら、半分こだ。']],
    props: [['desk', 300, 178], ['desk', 560, 236], ['bat', 700, 200], ['trash', 1010, 176], ['desk', 1250, 180], ['desk', 1290, 192], ['pipe', 1500, 235], ['trash', 1700, 178], ['desk', 1980, 176], ['bat', 2080, 236], ['desk', 2200, 178]],
    shops: [{ x: 1160, yatai: 1, name: '購買部・出張所', goods: ['coffee', 'korokke', 'ramen', 'yakitori', 'crepe', 'drink', 'katsu', 'bookWhirl', 'bookDive'] }],
  },
];
