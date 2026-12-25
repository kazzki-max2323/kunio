// ミミまると風の島：ゲーム本体
'use strict';
const $ = id => document.getElementById(id);
const R = .4, H = 1.3, STEP = 1 / 120, CLIFF = .66, DAY = 420;
Object.assign(Input, { arrowsMove: false, camKeys: ['ArrowLeft', 'ArrowRight'], sticky: ['jump', 'sword', 'talk', 'dash'], cfg: {
  jump: { pad: [0], keys: ['Space'], key: 'スペース' }, talk: { pad: [1], keys: ['KeyE', 'Enter'], key: 'E' }, sword: { pad: [2, 3], keys: ['KeyJ'], key: 'J' },
  dash: { pad: [5, 7], keys: ['ShiftLeft', 'ShiftRight'], key: 'Shift' }, lock: { pad: [4, 6], keys: ['KeyQ', 'KeyL'], key: 'Q' }, map: { pad: [8], keys: ['KeyM'], key: 'M' },
  start: { pad: [9], keys: ['KeyP', 'Escape'], key: 'P' }, reset: { pad: [11], keys: ['KeyC'], key: 'C' }, ok: { pad: [0, 1], keys: [], key: 'Enter' } } });
const TUNES = {
  field: { tempo: 84, bass: [45, 48, 41, 43, 45, 48, 41, 40], tune: '76 - - 79 - - 81 - 79 - 76 - 74 - - - 72 - - 76 - - 77 - 76 - 74 - 71 - - - 69 - - 72 - 76 79 - 84 - 83 - 79 - - - 81 - 77 - 74 - 72 - 71 - 74 - 76 - - -'.split(' ') },
  boss: { tempo: 150, bass: [40, 40, 43, 45, 40, 40, 46, 47], tune: '64 - 71 - 70 71 - 67 64 - 63 64 - - 59 - 67 - 74 - 73 74 - 71 72 - 71 69 - - 67 - 64 - 71 - 70 71 - 76 75 - 71 67 - - 64 - 70 - 69 70 - 74 - 70 71 - - 66 63 - 59 -'.split(' ') }
};
const play = k => { Sound.start(null); if (k) { const t = TUNES[k]; Sound.tune = { m: t.tune, b: t.bass, step: 30 / t.tempo }; } };

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, coarse = matchMedia('(pointer:coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.3 : 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(52, 1, .1, 900);
const P = { pos: new V3(), vel: new V3(), yaw: Math.PI, st: 'walk' };
const FRESH = () => ({ v: 1, x: 0, z: 98, hp: 4, max: 4, stam: 100, acorn: 0, sword: 1, shard: [], chest: [], chick: [], camp: [], rings: false, gems: false, boss: false, met: false, t: .06, time: 0 });
let D = FRESH(), hasSave = false; // D = セーブされる進みぐあい
const KEY = 'mimimaru-world'; const fix = s => s && s.v === 1 && Array.isArray(s.shard) ? Object.assign(FRESH(), s) : null;
try { const s = fix(JSON.parse(localStorage.getItem(KEY) || 'null')); if (s) { D = s; hasSave = true; } } catch (e) { }
const store = () => { if (P.safe) { D.x = P.safe.x; D.z = P.safe.z; } try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { } };
const GAME = window.GAME = { mode: 'title', P, get D() { return D; }, god: false };

// ================= 世界をつくる =================
const solids = [], foes = [], items = [], chests = [], chicks = [], folk = [], shrines = [], rings = [], gems = [], waves = [], rocks = [], signs = [], ticks = [];
const DRAFTS = [{ x: -4, z: -34, r: 3.6, top: 27 }, { x: -66, z: -40, r: 3.6, top: 34 }, { x: 44, z: -44, r: 3.4, top: 24 }, { x: 95, z: 27, r: 3.4, top: 27 }];
makeLand(scene); const nature = makeNature(scene, solids); Grass.init(scene); Sky.init(scene); const mapImg = makeMap(320);
const waterTex = canvasTex(256, (g, s) => { g.fillStyle = '#3fb4d8'; g.fillRect(0, 0, s, s); g.lineWidth = 3; for (let k = 0; k < 26; k++) { const x = Math.random() * s, y = Math.random() * s, r = 5 + Math.random() * 14; g.strokeStyle = k % 4 ? '#52bfdd' : '#86d5ea'; for (const a of [-s, 0, s]) for (const b of [-s, 0, s]) { g.beginPath(); g.ellipse(x + a, y + b, r * 1.6, r * .6, 0, 0, TAU); g.stroke(); } } }, 110);
const water = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000), new THREE.MeshLambertMaterial({ map: waterTex, transparent: true, opacity: .82 })); water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);
const glow = (c, o = .35) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide });
const at = (x, z, dy = 0) => group(scene, x, ground(x, z) + dy, z);
const cylS = (x, z, r, h) => { const s = { x, z, r, top: ground(x, z) + h, h: h + 1 }; solids.push(s); return s; };

function house(x, z, c, big = 1) {
  const g = at(x, z), w = 5 * big, l = 4.4 * big; const b = new THREE.Mesh(slabGeo(w, l, 3.6, .3), mat('#fff3dc')); b.position.y = 3; b.castShadow = b.receiveShadow = true; g.add(b);
  const roof = part(g, new THREE.ConeGeometry(1, 1, 4, 1), mat(c, { flatShading: true }), 0, 4.2, 0, w * .86, 2.6, l * .92); roof.rotation.y = Math.PI / 4; // 四角い屋根
  part(g, G.box, '#8a5a38', 0, .95, l / 2, 1.2, 1.9, .14); part(g, G.ball, '#ffc928', .4, .95, l / 2 + .1, .08); for (const k of [-1, 1]) { part(g, G.box, '#ffffff', k * w * .32, 1.7, l / 2, 1, 1, .1); part(g, G.box, mat('#8fd8f5', { emissive: '#3a5a20' }), k * w * .32, 1.7, l / 2 + .03, .78, .78, .1); }
  part(g, G.box, '#d8bfa0', w * .25, 5, -.6, .6, 1.6, .6); solids.push({ x, z, w, l, top: g.position.y + 3, h: 5, big: true });
}
{ // 村
  const v = PLACE.village; house(v.x - 10, v.z - 8, '#ff6f4f', 1.15); house(v.x + 9, v.z - 10, '#2fa7a0'); house(v.x + 13, v.z + 3, '#f2a52c'); house(v.x - 13, v.z + 4, '#7c6fd0');
  const w = at(v.x, v.z); part(w, G.cyl, '#b8b2a6', 0, .45, 0, 1.3, .9, 1.3); part(w, G.cyl, '#3aa0cf', 0, .88, 0, 1.05, .08, 1.05); for (const k of [-1, 1]) part(w, G.cyl, '#8a5a38', k * 1.1, 1.4, 0, .1, 1.6, .1); part(w, G.cone, '#ff6f4f', 0, 2.6, 0, 1.7, 1, 1.7); cylS(v.x, v.z, 1.35, .95);
  const m = at(v.x + 1, v.z - 20); part(m, new THREE.CylinderGeometry(.62, 1, 1, 10), '#fff3dc', 0, 3.6, 0, 2.2, 7.4, 2.2); part(m, G.cone, '#2fa7a0', 0, 8, 0, 1.9, 2, 1.9); cylS(v.x + 1, v.z - 20, 2.1, 7); const f = group(m, 0, 6.6, 1.8); for (let k = 0; k < 4; k++) { const a = group(f); a.rotation.z = k * Math.PI / 2; part(a, G.box, '#8a5a38', 0, 2, 0, .16, 4, .1); part(a, G.box, '#ffffff', .45, 2.4, 0, .9, 3, .05); }
  part(f, G.ball, '#ffc928', 0, 0, .1, .3); ticks.push((t, dt) => f.rotation.z += dt * (D.boss ? 2.4 : .12)); // 風車。風がもどると元気に回る
}
{ // もりの野営地
  const c = PLACE.camp; for (const [x, z, a] of [[-7, 5, .6], [7, 5, -.6]]) { const g = at(c.x + x, c.z + z); part(g, new THREE.ConeGeometry(1, 1, 5), mat('#c0563b', { flatShading: true }), 0, 1.5, 0, 2.2, 3, 2.2); g.rotation.y = a; cylS(c.x + x, c.z + z, 1.7, 2.4); }
  const g = at(c.x, c.z + 4); for (let k = 0; k < 3; k++) { const l = part(g, G.cyl, '#6d4630', 0, .2, 0, .14, 1.6, .14); l.rotation.set(Math.PI / 2, 0, k * TAU / 6); } const f = part(g, G.cone, mat('#ffb02e', { emissive: '#ff5a00' }), 0, .8, 0, .4, 1.2, .4); ticks.push(t => f.scale.y = 1.2 + Math.sin(t * 13) * .25);
}
{ // さばくの遺跡と石の広場
  const q = PLACE.ruin; for (let k = 0; k < 9; k++) { const a = k * TAU / 9 + .2, x = q.x + Math.cos(a) * 14, z = q.z + Math.sin(a) * 14, h = [4.5, 2, 5, 1.2, 3.6, 5, 1.6, 4.2, 2.6][k], g = at(x, z); part(g, G.cyl, '#dcc79a', 0, h / 2, 0, .7, h, .7); part(g, G.box, '#cdb585', 0, .2, 0, 2, .5, 2); if (h > 4) part(g, G.box, '#cdb585', 0, h, 0, 1.8, .45, 1.8); cylS(x, z, .8, h); }
  const b = PLACE.arena; for (let k = 0; k < 12; k++) { const a = (k + .5) * TAU / 12, x = b.x + Math.cos(a) * 19.5, z = b.z + Math.sin(a) * 19.5, g = at(x, z), h = 3 + k * 7 % 4 * .7; part(g, G.box, k % 2 ? '#8f98a3' : '#a4abb3', 0, h / 2, 0, 1.8, h, .9).rotation.y = 0; g.rotation.y = -a + Math.PI / 2; part(g, G.ball, mat('#6fe0d0', { emissive: '#1f8f80' }), 0, h * .7, -.45, .2, .2, .08); cylS(x, z, .95, h); }
}
const barrier = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 26, 40, 1, true), glow('#8f7bff', .26)); barrier.position.set(PLACE.arena.x, PLACE.arena.y + 11, PLACE.arena.z); scene.add(barrier);

// ほこら
const SHRINES = [['camp', 0, -7, 'もりのほこら', '#4fd06a'], ['islet', 0, -.5, 'みずうみのほこら', '#39b7ff'], ['ruin', 0, -6, 'さばくのほこら', '#ffb52e'], ['peak', 0, 0, 'やまのほこら', '#d9c6ff']];
SHRINES.forEach(([k, dx, dz, name, c], id) => {
  const x = PLACE[k].x + dx, z = PLACE[k].z + dz, g = at(x, z), y = g.position.y; part(g, G.cyl, '#b9c2c9', 0, .1, 0, 2.3, .3, 2.3); part(g, G.cyl, '#d6dde2', 0, .22, 0, 1.7, .2, 1.7);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, px = Math.cos(a) * 1.9, pz = Math.sin(a) * 1.9; part(g, G.cyl, '#eef2f4', px, 1.6, pz, .2, 3, .2); part(g, G.ball, c, px, 3.25, pz, .27); solids.push({ x: x + px, z: z + pz, r: .24, top: y + 3.4, h: 4 }); }
  solids.push({ x, z, r: 2.2, top: y + .25, h: 2, dais: true }); part(g, new THREE.TorusGeometry(1.9, .14, 8, 32), '#eef2f4', 0, 3.2, 0, 1).rotation.x = Math.PI / 2;
  const orb = part(g, new THREE.OctahedronGeometry(.45), mat(c, { emissive: c, emissiveIntensity: .6 }), 0, 1.5, 0, 1, 1.4, 1), bar = part(g, G.ball, glow(c, .3), 0, 1.2, 0, 2.6); bar.castShadow = false; const beam = part(g, new THREE.CylinderGeometry(.5, .5, 60, 12, 1, true), glow(c, .2), 0, 32, 0, 1); beam.castShadow = beam.receiveShadow = false; shrines.push({ id, x, z, y, name, c, orb, bar, beam, k });
});
const isOpen = i => [() => D.camp.length >= 4, () => D.rings, () => D.gems, () => true][i]();

// 風の輪：塔の上から湖の小島へ
{ const a = PLACE.tower, b = PLACE.islet; for (let i = 0; i < 5; i++) { const u = .16 + i * .165, x = lerp(a.x, b.x, u), z = a.z + Math.sin(u * TAU) * 2.6, m = new THREE.Mesh(new THREE.TorusGeometry(2.5, .2, 10, 36), mat('#ffe27a', { emissive: '#c98a00' }).clone()); m.position.set(x, a.y + 2.8 - u * 9, z); m.rotation.y = Math.PI / 2; scene.add(m); rings.push({ m, x, y: m.position.y, z, got: false }); } }
const plate = at(PLACE.tower.x, PLACE.tower.z); part(plate, G.cyl, '#eef2f4', 0, .05, 0, 1.4, .2, 1.4); const plateTop = part(plate, G.cyl, mat('#ffe27a', { emissive: '#7a5200' }), 0, .14, 0, 1.05, .14, 1.05);
// 星の石：星の少ない順にたたく
[[-6, 1, 3], [-3, 5, 1], [3, 5, 4], [6, 1, 2]].forEach(([dx, dz, n]) => { const x = PLACE.ruin.x + dx, z = PLACE.ruin.z + dz, g = at(x, z); part(g, G.box, '#c9ae7a', 0, .9, 0, 1.2, 1.8, .9); const c = part(g, new THREE.OctahedronGeometry(.5), mat('#86919c').clone(), 0, 2.4, 0, 1, 1.2, 1); for (let i = 0; i < n; i++) for (const s of [-1, 1]) part(g, G.ball, mat('#fff3a8', { emissive: '#d99a00' }), (i % 2 - (n > 1 ? .5 : 0)) * .5 + (n === 3 && i === 2 ? .25 : 0), 1.25 - (i >> 1) * .5, s * .46, .14, .14, .06); cylS(x, z, .75, 1.8); gems.push({ x, z, y: g.position.y, c, n, on: false }); });

// 宝箱・ひよこ・住人・立て札
const CHESTS = [[-14, 106, 5], [-91, 27, 'power'], [70, 19, 10], [84, 82, 15], [-31, -77, 'heart'], [106, 17, 10], [-6, -108, 20], [58, -56, 'stam'], [-112, -8, 20], [20, 118, 10], [-52, -48, 15], [112, -34, 'heart']];
CHESTS.forEach(([cx, cz, gift], id) => { const [x, z] = settle(cx, cz), g = at(x, z), b = part(g, G.box, '#c97a35', 0, .32, 0, 1.1, .64, .75), l = group(g, 0, .64, -.37); part(l, G.box, '#e09245', 0, .14, .37, 1.14, .3, .8); part(l, G.box, '#ffd23e', 0, .1, .8, .26, .34, .1); for (const k of [-1, 1]) part(g, G.box, '#ffd23e', k * .4, .33, 0, .12, .68, .79); g.rotation.y = id * 1.3; cylS(x, z, .6, .8); chests.push({ id, x, z, y: g.position.y, l, gift }); });
function makeChick() { const r = new THREE.Group(), g = group(r); part(g, G.ball, '#ffdb3d', 0, .3, 0, .27, .27, .3); part(g, G.ball, '#ffdb3d', 0, .6, .08, .2); part(g, G.cone, '#ff8a1f', 0, .58, .3, .06, .14, .06).rotation.x = Math.PI / 2; eyes(g, .64, .25, .09, .032); for (const k of [-1, 1]) part(g, G.ball, '#ffc61a', k * .25, .33, -.03, .07, .16, .2); return { root: r, g }; }
[[-34, 100], [-98, 46], [58, 92], [6, -28], [46, 4]].forEach(([cx, cz], id) => { const [x, z] = settle(cx, cz), m = makeChick(); scene.add(m.root); chicks.push({ id, m, x, z, hx: PLACE.village.x - 8 + id * 1.1, hz: PLACE.village.z + 9.5 + id % 2 }); });
function makeFolk(c, hat) { const r = new THREE.Group(), g = group(r); part(g, G.ball, c, 0, .55, 0, .5, .58, .45); part(g, G.ball, '#c79a6d', 0, 1.2, 0, .44, .42, .42); part(g, G.ball, '#f3dcbc', 0, 1.08, .28, .27, .2, .2); part(g, G.ball, '#4b2e2a', 0, 1.18, .48, .09, .07, .06); eyes(g, 1.32, .37, .16, .055); for (const k of [-1, 1]) { part(g, G.ball, '#c79a6d', k * .36, 1.52, 0, .14); part(g, G.ball, '#c79a6d', k * .5, .62, .12, .12, .2, .12); part(g, G.ball, '#6d4630', k * .2, .08, .08, .16, .1, .22); } if (hat) { part(g, G.cyl, hat, 0, 1.56, 0, .5, .06, .5); part(g, G.ball, hat, 0, 1.6, 0, .3, .28, .3); } return { root: r, g }; }
const V = PLACE.village;
const elder = () => D.boss ? ['風がもどったのう。ほんとうにありがとう、ミミまる。', '島はまだまだ広い。ゆっくり歩いてまわるとええ。']
  : D.shard.length >= 4 ? ['4つのかけらがそろったか！', '北東の「石の広場」で、岩の巨人ゴロガンがまっておる。', '地面にめりこんだ手をたたくと、巨人はひっくり返るそうじゃ。']
  : D.met ? ['のこりのほこらは、空にのびる光の柱が目じるしじゃ。', '西の森、東の湖、南東のさばく、北の岩山。どこから行ってもええぞ。']
  : ['おお、ミミまる。島から風が消えてしまったんじゃ。', '岩の巨人ゴロガンが風をのみこみ、北東の「石の広場」にとじこもった。', '4つのほこらの「風のかけら」をあつめれば、広場の結界がとける。', '西の森、東の湖、南東のさばく、北の岩山。どこから行ってもええぞ。', '光の柱が目じるしじゃ。この島のどこへでも、登って、とんで、行くがよい。'];
const kid = () => { const n = D.chick.length; return n >= 5 ? ['ひよこがぜんぶ帰ってきた！ ミミまる、だいすき！'] : ['ひよこが5わ、いなくなっちゃったの…。', n ? `あと${5 - n}わ！ 海べ、森、さばく、岩山のふもと、湖のほとりをさがしてみて。` : '見つけたらさわってあげて。じぶんで村に帰ってくるよ。']; };
[['村長', '#7c6fd0', '#5b4fb0', 0, 5, elder], ['はる', '#ff8fb0', '', -7, 7, kid], ['お店のタヌ', '#2fa7a0', '#f2a52c', 8, -4, () => 'shop'], ['釣り人', '#5c9bd6', '#e8d5a0', 14, 10, () => ['崖はそのまま歩いていけば登れるよ。黄色い輪が、がんばりゲージさ。', 'なくなると落ちるから、段のところで休むといい。', '空中でジャンプをおし続ければ、耳でどこまでもすべっていけるよ。']]]
  .forEach(([name, c, hat, dx, dz, say]) => { const m = makeFolk(c, hat), x = V.x + dx, z = V.z + dz; m.root.position.set(x, ground(x, z), z); if (name === 'はる') m.root.scale.setScalar(.75); scene.add(m.root); cylS(x, z, .5, 1.6); folk.push({ name, m, x, z, say }); });
[[2, 90, ['そよかぜ村は、このすぐ先。', 'まずは村長に話を聞こう。']], [PLACE.ruin.x - 1.8, PLACE.ruin.z - 1, ['「星の すくない 石から じゅんに たたけ」']], [PLACE.tower.x - 2.4, PLACE.tower.z + 2.6, ['「風の輪を 5つ くぐれば 小島のほこらが ひらく」', '丸い台をふむと輪があらわれるよ。とちゅうで地面や水についたら、やりなおし。']], [92, 27, ['塔へは、この風にのっていける。', 'ジャンプをおし続けて、耳をひろげよう。']], [44, -20, ['この先、石の広場。', '4つのかけらを持たぬ者は通れない。']], [PLACE.camp.x + 13, PLACE.camp.z + 2, ['いたずらモグラに注意！ 4ひき全部たおせば、ほこらがひらくよ。']]]
  .forEach(([x, z, say]) => { const g = at(x, z); part(g, G.cyl, '#8a5a38', 0, .6, 0, .08, 1.2, .08); part(g, G.box, '#c98f55', 0, 1.2, 0, 1.3, .75, .12); part(g, G.box, '#8a5a38', 0, 1.25, .07, .9, .07, .02); part(g, G.box, '#8a5a38', 0, 1.08, .07, .7, .07, .02); signs.push({ name: '立て札', x, z, y: g.position.y, say: () => say }); });
// 上昇気流
const wind = new THREE.InstancedMesh(new THREE.BoxGeometry(.06, 1.6, .06), glow('#ffffff', .6), DRAFTS.length * 26); wind.frustumCulled = false; scene.add(wind); DRAFTS.forEach(d => { const m = new THREE.Mesh(new THREE.CylinderGeometry(d.r, d.r * .8, d.top - ground(d.x, d.z), 24, 1, true), glow('#d8fff5', .13)); m.position.set(d.x, (d.top + ground(d.x, d.z)) / 2, d.z); scene.add(m); });

// 敵
function makeMole() { const r = new THREE.Group(), g = group(r); part(g, G.ball, '#7a4d5c', 0, .7, 0, .58, .72, .5); part(g, G.ball, '#c98f92', 0, .55, .24, .38, .45, .3); part(g, G.ball, '#ff7f8f', 0, 1.02, .52, .13); eyes(g, 1.2, .38, .19, .065, true); part(g, G.cyl, '#d9b23c', 0, 1.42, 0, .5, .14, .5); part(g, G.ball, '#d9b23c', 0, 1.45, 0, .42, .32, .42); for (const k of [-1, 1]) part(g, G.ball, '#5b3745', k * .25, .06, .08, .2, .12, .26); const arm = group(g, -.55, .85, .05); part(arm, G.ball, '#7a4d5c', 0, -.1, .1, .16); const c = part(arm, G.cyl, '#a5713f', 0, .05, .6, .13, 1.1, .13); c.rotation.x = Math.PI / 2; part(arm, G.ball, '#8a5a38', 0, .05, 1.15, .24); part(g, G.ball, '#7a4d5c', .55, .7, .15, .16); return { root: r, g, arm }; }
function foe(kind, x, z, camp) { [x, z] = settle(x, z); const m = kind === 'mole' ? makeMole() : kind === 'jelly' ? makeJelly(['#ef5fa7', '#8a6bf0', '#38b6e8'][foes.length % 3]) : makeSpiky(); m.root.position.set(x, ground(x, z), z); if (kind === 'jelly') m.root.scale.setScalar(1.25); scene.add(m.root); const hp = { mole: 4, jelly: 2, spiky: 2 }[kind], e = { kind, m, pos: m.root.position, hx: x, hz: z, hp, hp0: hp, a: x, t: x % 3, st: 'idle', inv: 0, kx: 0, kz: 0, camp, r: .6, h: kind === 'mole' ? 1.7 : 1.1, dead: 0 }; if (camp !== undefined && D.camp.includes(camp)) { e.dead = 9; m.root.visible = false; } foes.push(e); return e; }
{ const c = PLACE.camp; [[-4, 1], [4, 0], [-2, 8], [3, 9]].forEach(([x, z], i) => foe('mole', c.x + x, c.z + z, i));
  for (const [x, z] of [[-18, 74], [-26, 40], [48, 58], [-50, 58], [-44, 2], [30, 6], [14, -8], [-60, 60], [52, -14], [0, 22], [-90, 60]]) foe('jelly', x, z); for (const [x, z] of [[62, 66], [86, 68], [92, 84], [66, 92], [-10, -96], [20, -92]]) foe('spiky', x, z); for (const [x, z] of [[36, -34], [44, -40], [-48, 30], [96, -26], [22, -60]]) foe('mole', x, z); }

// ================= 主人公・剣・ふきだしなど =================
const hero = makeHero(); hero.root.scale.setScalar(1.05); scene.add(hero.root);
const sword = group(hero.arms[0], 0, -.3, 0); part(sword, G.box, '#7a4a2c', 0, 0, .02, .07, .07, .26); part(sword, G.box, '#ffc928', 0, 0, .17, .32, .1, .08); part(sword, G.box, mat('#e8fbff', { emissive: '#3d7f8c' }), 0, 0, .62, .13, .045, .85); part(sword, G.cone, mat('#e8fbff', { emissive: '#3d7f8c' }), 0, 0, 1.13, .075, .2, .03).rotation.x = Math.PI / 2;
const slash = new THREE.Mesh(new THREE.RingGeometry(1.05, 2.2, 28, 1, 0, 2.6), glow('#e9fdff', .8)); slash.rotation.order = 'YXZ'; scene.add(slash);
const blob = new THREE.Mesh(new THREE.CircleGeometry(.5, 24), glow('#0a1024', .36)); blob.rotation.x = -Math.PI / 2; scene.add(blob);
const mark = part(scene, G.cone, glow('#ffdc3d', .95), 0, 0, 0, .22, .45, .22); mark.rotation.x = Math.PI; mark.castShadow = false;
const spots = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 32), glow('#ff3b2f', .85)), f = new THREE.Mesh(new THREE.CircleGeometry(1, 32), glow('#ff3b2f', .28)); m.add(f); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; });
const Fx = { list: [], m: new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshBasicMaterial(), 260), o: new THREE.Object3D(), c: new THREE.Color(),
  burst(x, y, z, n, cols, sp = 4, up = 4, size = .15, g = 11) { for (let i = 0; i < n && this.list.length < 260; i++) { const a = Math.random() * TAU, s = sp * (.4 + Math.random() * .6); this.list.push({ p: new V3(x, y, z), v: new V3(Math.cos(a) * s, up * (.3 + Math.random()), Math.sin(a) * s), t: 0, l: .4 + Math.random() * .5, s: size * (.6 + Math.random() * .8), c: cols[i % cols.length], g }); } },
  step(dt) { this.list = this.list.filter(q => (q.t += dt) < q.l); this.list.forEach((q, i) => { q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); this.o.position.copy(q.p); this.o.scale.setScalar(q.s * (1 - q.t / q.l)); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); this.m.setColorAt(i, this.c.set(q.c)); }); this.m.count = this.list.length; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; } };
Fx.m.frustumCulled = false; Fx.m.setColorAt(0, Fx.c); Fx.m.count = 0; scene.add(Fx.m);
function item(kind, x, y, z, still) { const g = new THREE.Group(); if (kind === 'acorn') { part(g, G.ball, '#c98238', 0, 0, 0, .16, .2, .16); part(g, G.ball, '#7a4a2c', 0, .12, 0, .18, .1, .18); part(g, G.cyl, '#7a4a2c', 0, .24, 0, .03, .1, .03); } else { const m = mat('#ff4a5f', { emissive: '#7a0a1a' }); for (const k of [-1, 1]) part(g, G.ball, m, k * .1, .06, 0, .14, .15, .1); part(g, G.cone, m, 0, -.11, 0, .2, .3, .1).rotation.x = Math.PI; } g.position.set(x, y, z); scene.add(g); items.push({ kind, g, p: g.position, v: still ? new V3() : new V3((Math.random() - .5) * 4, 5, (Math.random() - .5) * 4), t: 0 }); }

let camYaw = 0, camPitch = .32, shake = 0, clock = 0, freeze = 0, lockT = null, ringRun = false, gemStep = 0, saveT = 0;
const camPos = new V3(), camAt = new V3();

// ================= 当たり判定 =================
function inside(s, x, z, pad) { if (s.r) return Math.hypot(x - s.x, z - s.z) < s.r + pad; const dx = Math.max(Math.abs(x - s.x) - s.w / 2, 0), dz = Math.max(Math.abs(z - s.z) - s.l / 2, 0); return Math.hypot(dx, dz) < pad || (!dx && !dz); }
function pushOut(s, p) {
  if (s.r) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || .001, m = s.r + R; if (d < m) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } return; }
  const cx = clamp(p.x, s.x - s.w / 2, s.x + s.w / 2), cz = clamp(p.z, s.z - s.l / 2, s.z + s.l / 2), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
  if (d > 1e-5) { if (d < R) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; } return; }
  const ox = s.w / 2 - Math.abs(p.x - s.x), oz = s.l / 2 - Math.abs(p.z - s.z); if (ox < oz) p.x = s.x + Math.sign(p.x - s.x || 1) * (s.w / 2 + R); else p.z = s.z + Math.sign(p.z - s.z || 1) * (s.l / 2 + R);
}
const around = (x, z, m = 5) => solids.filter(s => Math.abs(s.x - x) < m && Math.abs(s.z - z) < m);

// ================= プレイヤー =================
function place(x, z, yaw) { P.pos.set(x, ground(x, z), z); for (const s of around(x, z)) if (s.dais && inside(s, x, z, 0)) P.pos.y = s.top; P.vel.set(0, 0, 0); if (yaw !== undefined) P.yaw = yaw; Object.assign(P, { st: 'walk', on: true, coy: 0, buf: 0, stam: D.stam, tired: false, inv: 0, stun: 0, atk: 0, combo: 0, leap: 0, dodge: 0, glide: false, out: false, sq: 0, run: 0, swing: 0 }); P.safe = { x, z }; }
function hurt(fx, fz, n = 1) {
  if (P.inv > 0 || GAME.god || P.out || GAME.mode !== 'play') return; D.hp = Math.max(0, D.hp - n); P.inv = 1.5; P.stun = .3; P.atk = 0; P.st = 'walk'; P.on = false; const l = Math.hypot(fx, fz) || 1; P.vel.set(fx / l * 7, 5.5, fz / l * 7); Sound.play('hurt'); shake = .3; freeze = .05; Input.rumble(200, .8); hud(); if (D.hp <= 0) down();
}
function down() { P.out = true; Sound.play('lost'); play(null); setTimeout(() => wipe(() => { D.hp = D.max; if (boss.st !== 'gone') bossReset(); const c = [...D.shard.map(i => [shrines[i].x, shrines[i].z + 4]), [V.x, V.z + 8]].sort((a, b) => Math.hypot(a[0] - P.pos.x, a[1] - P.pos.z) - Math.hypot(b[0] - P.pos.x, b[1] - P.pos.z))[0]; place(c[0], c[1], 0); snap(); hud(); play('field'); pop('ちかくの安全な場所で目がさめた'); }), 1000); }
function splash() { D.hp = Math.max(0, D.hp - 1); hud(); Sound.play('hurt'); if (D.hp <= 0) return down(); P.out = true; const s = P.safe; wipe(() => { place(s.x, s.z); snap(); }); }
const spend = n => { P.stam = Math.max(0, P.stam - n); P.rest = .5; if (P.stam <= 0) P.tired = true; };

function pstep(dt) {
  const I = Input, p = P.pos, v = P.vel; if (P.out) { v.y -= 20 * dt; const g = Math.max(ground(p.x, p.z), -.7); p.y = Math.max(p.y + v.y * dt, g); return; }
  const s = Math.sin(camYaw), c = Math.cos(camYaw); P.stun = Math.max(0, P.stun - dt); P.inv = Math.max(0, P.inv - dt); P.dodge = Math.max(0, P.dodge - dt); P.atk = Math.max(0, P.atk - dt); P.rest = Math.max(0, (P.rest || 0) - dt);
  let ix = I.x * c + I.y * s, iz = -I.x * s + I.y * c; if (P.stun) ix = iz = 0; const mag = Math.min(1, Math.hypot(ix, iz)); let sl = slope(p.x, p.z); const ux = sl.gx / (sl.g || 1), uz = sl.gz / (sl.g || 1);
  if (P.st === 'walk' && P.on && !P.rest) P.stam = Math.min(D.stam, P.stam + 38 * dt); if (P.tired && P.stam > D.stam * .35) P.tired = false; P.glide = false;
  P.buf = I.hit.jump ? .13 : (P.buf || 0) - dt;

  if (P.st === 'climb') {
    P.leap = Math.max(0, P.leap - dt); const up = P.leap ? 1 : -I.y, side = P.leap ? 0 : I.x, sp = P.leap ? 9 : 3, moving = Math.abs(up) + Math.abs(side) > .15; spend((moving ? 8.5 : 1.2) * dt);
    P.yaw += angDiff(Math.atan2(ux, uz), P.yaw) * Math.min(1, dt * 10); camYaw += angDiff(Math.atan2(-ux, -uz), camYaw) * dt * 1.6;
    const hs = Math.max(sl.ny, .1) * sp; p.x += (ux * up * hs - uz * side * 2.4 * Math.max(sl.ny, .55)) * dt; p.z += (uz * up * hs + ux * side * 2.4 * Math.max(sl.ny, .55)) * dt; p.y = ground(p.x, p.z); P.run += (moving ? 1 : 0) * dt * 7;
    if (P.buf > 0 && !P.leap) { P.buf = 0; if (I.y > .4) { P.st = 'walk'; P.on = false; v.set(-ux * 6, 8, -uz * 6); P.yaw += Math.PI; Sound.play('jump'); } else { spend(15); P.leap = .34; Sound.play('jump'); } }
    sl = slope(p.x, p.z); if (sl.ny > .8) { P.st = 'walk'; P.on = true; v.set(ux * 2, 0, uz * 2); } else if (P.tired || I.hit.talk) { P.st = 'walk'; P.on = false; v.set(-ux * 3, 0, -uz * 3); P.slip = .5; I.hit.talk = false; } else if (p.y < -.7) P.st = 'swim';
    for (const q of around(p.x, p.z)) if (p.y < q.top - .3 && p.y + H > q.top - q.h && inside(q, p.x, p.z, R)) pushOut(q, p); return;
  }
  if (P.st === 'swim') {
    const f = I.dash && mag > .2; spend((f ? 11 : mag > .1 ? 4 : 2) * dt); const sp = f ? 6 : 3.8; v.x = damp(v.x, ix * sp, 5, dt); v.z = damp(v.z, iz * sp, 5, dt); p.x += v.x * dt; p.z += v.z * dt; p.y = damp(p.y, -.62, 8, dt); if (mag > .1) P.yaw += angDiff(Math.atan2(ix, iz), P.yaw) * dt * 7; P.run += dt * (3 + mag * 5);
    if (ground(p.x, p.z) > -.66) { P.st = 'walk'; P.on = true; } if (P.stam <= 0 || Math.hypot(p.x, p.z) > 157) splash(); return;
  }
  // 歩く・走る・空中
  if (lockT && I.lock) { P.yaw += angDiff(Math.atan2(lockT.x - p.x, lockT.z - p.z), P.yaw) * Math.min(1, dt * 14); } else if (mag > .05 && !P.atk) P.yaw += angDiff(Math.atan2(ix, iz), P.yaw) * (1 - Math.exp(-(P.on ? 14 : 5) * dt));
  P.slip = Math.max(0, (P.slip || 0) - dt); P.coy = P.on ? .12 : P.coy - dt; const steep = sl.ny < CLIFF, sprint = I.dash && mag > .3 && P.on && !P.tired && !P.atk; if (sprint) spend(11 * dt);
  if (P.buf > 0 && P.coy > 0 && !P.stun) { // ジャンプ。注目中に横や後ろなら、身をかわすステップ
    P.buf = P.coy = 0; P.on = false; if (lockT && I.lock && mag > .4 && (I.x ** 2 > .3 || I.y > .3)) { v.set(ix * 9.5, 4.2, iz * 9.5); P.dodge = .42; P.inv = Math.max(P.inv, .42); Sound.play('spin'); } else { v.y = 9.6; Sound.play('jump'); } P.sq = .25; Fx.burst(p.x, p.y, p.z, 5, ['#fff'], 2, 1, .12, 0);
  }
  if (I.hit.sword && !P.stun) attack();
  const draft = DRAFTS.find(d => Math.hypot(p.x - d.x, p.z - d.z) < d.r && p.y < d.top);
  if (!P.on && I.jump && v.y < (draft ? 12 : -1.2) && !P.tired && !P.stun) { P.glide = true; if (draft) v.y = damp(v.y, 11, 5, dt); else { v.y = Math.max(v.y - 9 * dt, damp(v.y, -1.7, 12, dt)); spend(4.6 * dt); } } else v.y = Math.max(v.y - 25 * dt, -26);
  const top = P.atk ? 1.2 : P.glide ? 9 : P.tired ? 3 : sprint ? 9.2 : lockT && I.lock ? 4.2 : 5.6, ac = P.dodge || P.stun ? 0 : P.on ? 45 : P.glide ? 11 : 15, ex = ix * top - v.x, ez = iz * top - v.z, el = Math.hypot(ex, ez), k = el ? Math.min(1, ac * (P.on || mag ? 1 : .3) * dt / el) : 0; v.x += ex * k; v.z += ez * k;
  if (P.on && steep) { const d = v.x * ux + v.z * uz; if (d > -1) { v.x -= ux * (d + 1); v.z -= uz * (d + 1); } v.x -= ux * 16 * dt; v.z -= uz * 16 * dt; }
  p.x += v.x * dt; p.z += v.z * dt; const near = around(p.x, p.z);
  if (D.shard.length < 4 && !D.boss) { const dx = p.x - PLACE.arena.x, dz = p.z - PLACE.arena.z, d = Math.hypot(dx, dz); if (d < 18.6) { p.x += dx / d * (18.6 - d); p.z += dz / d * (18.6 - d); if (!P.told) { P.told = 1; pop(`結界がある。風のかけらが あと${4 - D.shard.length}つ`); setTimeout(() => P.told = 0, 5000); } } }
  for (const q of near) if (p.y < q.top - .36 && p.y + H > q.top - q.h && inside(q, p.x, p.z, R)) pushOut(q, p);
  const was = P.on, vy = v.y; p.y += v.y * dt; const g = ground(p.x, p.z); let fl = g, sol = false; for (const q of near) if (p.y <= q.top + (was ? .3 : 0) && p.y > q.top - .5 && inside(q, p.x, p.z, R - .05) && q.top > fl) { fl = q.top; sol = true; }
  sl = slope(p.x, p.z);
  if (g < -.75 && p.y < -.55 && !sol) { P.st = 'swim'; P.on = false; if (vy < -4) { Fx.burst(p.x, 0, p.z, 18, ['#fff', '#a5e4f2'], 3, 6, .2); Sound.play('spin'); } v.y = 0; return; }
  if (v.y <= .01 && (p.y <= fl + .001 || (was && p.y - fl < .4))) {
    p.y = fl; v.y = 0; P.on = true; const cliff = !sol && sl.ny < CLIFF, into = ix * sl.gx + iz * sl.gz;
    if (cliff && into > .25 * sl.g && !P.tired && P.stam > 4 && !P.slip && !P.stun) { P.st = 'climb'; v.set(0, 0, 0); P.leap = 0; return; }
    if (!was && vy < -6) { P.sq = -.25; Fx.burst(p.x, p.y, p.z, 6, ['#fff', '#e8dcc0'], 2.4, 1, .14, 0); } if (!cliff && g > .3 && !P.stun) P.safe = { x: p.x, z: p.z };
  } else P.on = false;
  if (Math.hypot(p.x, p.z) > 157) splash();
}
function attack() {
  if (P.atk > .12) { return; } P.combo = P.atkEnd > clock ? (P.combo + 1) % 3 : 0; P.atk = P.combo === 2 ? .46 : .34; P.atkEnd = clock + .75; P.swing = 1; P.hitDone = false; Sound.play('spin');
  let b = lockT && Input.lock ? lockT : null; if (!b) { let m = 4; for (const t of targets()) { const d = Math.hypot(t.x - P.pos.x, t.z - P.pos.z); if (d < m && Math.abs(t.y - P.pos.y) < 2.5) { m = d; b = t; } } } if (b) P.yaw = Math.atan2(b.x - P.pos.x, b.z - P.pos.z);
  if (P.on) { P.vel.x = Math.sin(P.yaw) * 5; P.vel.z = Math.cos(P.yaw) * 5; } setTimeout(strike, 70);
}
function targets() { const l = []; for (const f of foes) if (!f.dead) l.push({ x: f.pos.x, z: f.pos.z, y: f.pos.y, h: f.h, f, r: f.r }); for (const g of gems) if (!D.gems) l.push({ x: g.x, z: g.z, y: g.y, h: 2.4, g, r: .8 }); return l.concat(bossTargets()); }
function strike() {
  if (GAME.mode !== 'play' || P.out) return; const p = P.pos, reach = P.combo === 2 ? 2.7 : 2.2, dmg = D.sword * (P.combo === 2 ? 2 : 1); let hit = false;
  for (const t of targets()) { const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz); if (d > reach + t.r || Math.abs(angDiff(Math.atan2(dx, dz), P.yaw)) > 1.5 && d > t.r + .6 || p.y > t.y + t.h + .8 || p.y + 1.8 < t.y) continue; hit = true; if (t.f) hitFoe(t.f, dmg, dx, dz); else if (t.g) hitGem(t.g); else t.hit(dmg); }
  const fx = p.x + Math.sin(P.yaw) * 1.4, fz = p.z + Math.cos(P.yaw) * 1.4; if (Math.abs(p.y - ground(p.x, p.z)) < 1) { const n = Grass.cut(fx, fz, 1.5); if (n) { const y = ground(fx, fz) + .4; Fx.burst(fx, y, fz, 8, ['#6cc046', '#a5dd6a'], 3, 3, .1); if (Math.random() < .16) item(Math.random() < .35 ? 'heart' : 'acorn', fx, y, fz); } }
  if (hit) { freeze = .05; shake = Math.max(shake, .1); Input.rumble(80, .5); }
}
function hitFoe(f, n, dx, dz) { if (f.inv > 0) return; f.hp -= n; f.inv = .22; const l = Math.hypot(dx, dz) || 1; f.kx = dx / l * 9; f.kz = dz / l * 9; Sound.play('stomp', f.hp0 - f.hp); Fx.burst(f.pos.x, f.pos.y + .8, f.pos.z, 8, ['#fff', '#ffe27a'], 4, 3, .13); if (f.st !== 'swing') { f.st = 'ouch'; f.t = 0; } if (f.hp <= 0) { f.dead = .001; Fx.burst(f.pos.x, f.pos.y + .6, f.pos.z, 18, ['#c9a6ff', '#fff', '#8f7bff'], 4, 5, .2); for (let i = 0; i < (f.kind === 'mole' ? 4 : 2); i++) item('acorn', f.pos.x, f.pos.y + .8, f.pos.z); if (Math.random() < .4) item('heart', f.pos.x, f.pos.y + .8, f.pos.z); if (f.camp !== undefined) { D.camp.push(f.camp); if (D.camp.length >= 4) opened(0); else pop(`のこり ${4 - D.camp.length}ひき`); } } }
function hitGem(g) { if (g.on) return; if (g.n === gemStep + 1) { g.on = true; gemStep++; gemLook(); Sound.tone(440 * 2 ** (gemStep / 4), .5, { vol: .3 }); Fx.burst(g.x, g.y + 2.4, g.z, 12, ['#ffe27a', '#fff'], 3, 4); if (gemStep === 4) { D.gems = true; opened(2); } } else { gemStep = 0; gems.forEach(q => q.on = false); gemLook(); Sound.play('hurt'); pop('じゅんばんが ちがうみたい'); } }
function gemLook() { gems.forEach(g => { const on = g.on || D.gems; g.c.material.color.set(on ? '#ffc928' : '#86919c'); g.c.material.emissive.set(on ? '#b87400' : '#000'); }); }
function opened(i) { Sound.play('clear'); pop(shrines[i].name + 'が ひらいた！'); store(); hud(); }

// ================= 敵の動き =================
function fstep(dt) {
  const p = P.pos;
  for (const f of foes) {
    const dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz), g = f.m.g;
    if (f.dead) { f.dead += dt; f.m.root.scale.multiplyScalar(1 - dt * 5); if (f.dead > .5) f.m.root.visible = false; if (f.camp === undefined && f.dead > 100 && Math.hypot(p.x - f.hx, p.z - f.hz) > 60) { f.dead = 0; f.hp = f.hp0; f.st = 'idle'; f.pos.set(f.hx, ground(f.hx, f.hz), f.hz); f.m.root.scale.setScalar(f.kind === 'jelly' ? 1.25 : 1); f.m.root.visible = true; } continue; }
    f.m.root.visible = d < 85; if (d > 50) continue; f.t += dt; f.inv = Math.max(0, f.inv - dt); const see = d < (f.kind === 'mole' ? 12 : 8) && Math.abs(p.y - f.pos.y) < 4 && !P.out && P.st !== 'swim'; let sp = 0;
    if (f.st === 'ouch') { if (f.t > .35) { f.st = 'idle'; f.t = 0; } }
    else if (f.kind === 'mole') {
      if (f.st === 'idle') { sp = Math.sin(f.t * .8) > .2 ? 1.1 : 0; f.a += Math.sin(f.t * .5) * dt; if (Math.hypot(f.pos.x - f.hx, f.pos.z - f.hz) > 5) f.a = Math.atan2(f.hx - f.pos.x, f.hz - f.pos.z); if (see) { f.st = 'chase'; f.t = 0; f.pos.y += .01; Sound.tone(880, .12, { type: 'square', vol: .08 }); } f.m.arm.rotation.x = damp(f.m.arm.rotation.x, 0, 8, dt); }
      else if (f.st === 'chase') { f.a = Math.atan2(dx, dz); sp = f.t < .35 ? 0 : 4.1; if (!see && d > 17) { f.st = 'idle'; f.t = 0; } if (d < 2) { f.st = 'wind'; f.t = 0; } f.m.arm.rotation.x = damp(f.m.arm.rotation.x, -.4, 8, dt); }
      else if (f.st === 'wind') { f.a = Math.atan2(dx, dz); f.m.arm.rotation.x = damp(f.m.arm.rotation.x, -2.2, 12, dt); if (f.t > .55) { f.st = 'swing'; f.t = 0; f.done = false; Sound.play('spin'); } }
      else if (f.st === 'swing') { f.m.arm.rotation.x = damp(f.m.arm.rotation.x, .7, 26, dt); if (!f.done && f.t > .08) { f.done = true; if (d < 2.4 && Math.abs(p.y - f.pos.y) < 1.4 && Math.abs(angDiff(Math.atan2(dx, dz), f.a)) < 1.1) hurt(dx, dz); } if (f.t > 1) { f.st = 'chase'; f.t = .4; } }
      g.position.y = sp ? Math.abs(Math.sin(f.t * 10)) * .1 : 0;
    } else {
      if (f.st !== 'ouch') { const hop = Math.abs(Math.sin(f.t * 4)); f.a += angDiff(see ? Math.atan2(dx, dz) : Math.hypot(f.pos.x - f.hx, f.pos.z - f.hz) > 6 ? Math.atan2(f.hx - f.pos.x, f.hz - f.pos.z) : f.a + Math.sin(f.t * .7), f.a) * dt * 4; sp = f.kind === 'jelly' ? (see ? 3.4 : 1.2) * hop : see ? 3 : 1.3; if (f.kind === 'jelly') { g.position.y = hop * .3; g.scale.set(1.08 - hop * .16, .9 + hop * .2, 1.08 - hop * .16); } else g.rotation.z = Math.sin(f.t * 8) * .14; }
      if (d < f.r + R + .1 && p.y < f.pos.y + f.h && p.y + H > f.pos.y && f.st !== 'ouch') hurt(dx, dz);
    }
    f.kx = damp(f.kx, 0, 9, dt); f.kz = damp(f.kz, 0, 9, dt); const nx = f.pos.x + (Math.sin(f.a) * sp + f.kx) * dt, nz = f.pos.z + (Math.cos(f.a) * sp + f.kz) * dt; if (ground(nx, nz) > .6 && slope(nx, nz).ny > .6) { f.pos.x = nx; f.pos.z = nz; } for (const o of foes) if (o !== f && !o.dead) { const ax = f.pos.x - o.pos.x, az = f.pos.z - o.pos.z, m = Math.hypot(ax, az); if (m < 1.2 && m > .01) { f.pos.x += ax / m * dt * 2; f.pos.z += az / m * dt * 2; } }
    f.pos.y = ground(f.pos.x, f.pos.z); f.m.root.rotation.y += angDiff(f.a, f.m.root.rotation.y) * Math.min(1, dt * 9);
  }
}

// ================= ボス：岩の巨人ゴロガン =================
const boss = (() => {
  const a = PLACE.arena, dod = new THREE.DodecahedronGeometry(1, 0), st = (c, e) => mat(c, { flatShading: true, ...e }), g = group(scene, a.x, a.y, a.z), b = group(g, 0, 4, 0);
  part(b, dod, st('#7d8894'), 0, 0, 0, 2.9, 2.5, 2.2); part(b, dod, st('#96a1ab'), 0, 2.6, .3, 1.45, 1.2, 1.3); part(b, dod, st('#68737f'), 0, -2, 0, 1.8, 1.2, 1.5); for (const k of [-1, 1]) { part(b, dod, st('#8b96a1'), k * 2.7, 1.3, 0, 1.2); part(b, G.ball, st('#ffd23e', { emissive: '#ff9a00' }), k * .5, 2.75, 1.45, .25, .2, .14); part(b, G.box, '#4b5560', k * .52, 3.1, 1.45, .75, .18, .3).rotation.z = k * .35; part(b, G.ball, '#5fae4a', k * 1.6, 1.9, -.2, 1.1, .4, 1); } part(b, G.ball, '#5fae4a', 0, 3.6, .1, 1.1, .4, 1);
  const core = part(b, new THREE.OctahedronGeometry(.85), mat('#48e6d0', { emissive: '#12a08c' }).clone(), 0, .1, 2.1, 1, 1.2, .8);
  const hands = [-1, 1].map(k => { const h = group(scene, a.x + k * 5, a.y + 1.4, a.z + 1); part(h, dod, st('#96a1ab'), 0, 0, 0, 1.45, 1.25, 1.5); for (let i = 0; i < 4; i++) part(h, dod, st('#7d8894'), (i - 1.5) * .75, -.45, 1.3, .42, .5, .6); part(h, G.ball, '#5fae4a', 0, 1.1, -.2, .9, .25, .8); return { h, p: h.position, k, stuck: 0, lift: 0 }; });
  return { g, b, core, hands, st: 'sleep', t: 0, hp: 30, stun: 0, x: a.x, z: a.z, y: a.y, inv: 0, yaw: 0, next: 0 };
})();
function bossReset() { Object.assign(boss, { st: 'sleep', t: 0, hp: 30, stun: 0, inv: 0 }); boss.hands.forEach(h => h.stuck = 0); spots.forEach(s => s.visible = false); waves.splice(0).forEach(w => scene.remove(w.m)); rocks.splice(0).forEach(r => scene.remove(r.m)); $('boss').hidden = true; }
function bossTargets() { const b = boss, l = []; if (b.st === 'down') { const c = Math.sin(b.yaw), s = Math.cos(b.yaw); l.push({ x: b.x + c * 2.6, z: b.z + s * 2.6, y: b.y, h: 3.4, r: 1.1, hit: hitCore, big: 1 }); } else if (b.st !== 'sleep' && b.st !== 'dead' && b.st !== 'gone') for (const h of b.hands) if (h.stuck > 0) l.push({ x: h.p.x, z: h.p.z, y: b.y, h: 2, r: 1.3, big: 1, hit: n => { if (h.inv > clock) return; h.inv = clock + .2; b.stun += n; Sound.play('crate'); Fx.burst(h.p.x, b.y + 1.2, h.p.z, 10, ['#96a1ab', '#ffe27a'], 4, 4, .18); bossHud(); if (b.stun >= 6) { b.st = 'down'; b.t = 0; b.stun = 0; b.hands.forEach(q => q.stuck = 0); spots.forEach(q => q.visible = false); Sound.play('boss'); shake = .6; pop('いまだ！ 胸のコアをたたけ！'); } } }); return l; }
function hitCore(n) { const b = boss; if (b.inv > 0) return; b.inv = .2; b.hp -= n; Sound.play('stomp', 2); Fx.burst(b.x + Math.sin(b.yaw) * 2.6, b.y + 2, b.z + Math.cos(b.yaw) * 2.6, 14, ['#48e6d0', '#fff'], 5, 5, .2); shake = .25; bossHud(); if (b.hp <= 0) { b.st = 'dead'; b.t = 0; play(null); Sound.play('boss'); $('boss').hidden = true; waves.splice(0).forEach(w => scene.remove(w.m)); rocks.splice(0).forEach(r => scene.remove(r.m)); } }
function bossHud() { const b = boss; $('boss').hidden = false; $('boss').innerHTML = `<span>ゴロガン</span><div class="bar"><i style="width:${Math.max(0, b.hp) / 30 * 100}%"></i></div>`; }
function wave(x, z, max) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .035, 8, 56), glow('#ffe27a', .9)); m.rotation.x = Math.PI / 2; m.position.set(x, boss.y + .25, z); scene.add(m); waves.push({ x, z, r: 1.4, max, m }); }
function bstep(dt) {
  const b = boss, p = P.pos, dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), rage = b.hp <= 15, A = PLACE.arena; b.t += dt; b.inv = Math.max(0, b.inv - dt);
  for (const w of waves) { w.r += dt * 9; w.m.scale.set(w.r, w.r, 2); w.m.material.opacity = clamp((w.max - w.r) / 3, 0, .9); if (!w.hit && Math.abs(Math.hypot(p.x - w.x, p.z - w.z) - w.r) < .45 && p.y < b.y + .7) { w.hit = 1; hurt(p.x - w.x, p.z - w.z); } if (w.r > w.max) scene.remove(w.m); } for (let i = waves.length; i--;) if (waves[i].r > waves[i].max) waves.splice(i, 1);
  for (const r of rocks) { r.t += dt; const u = r.t / 1.15; r.m.position.y = b.y + 16 * (1 - u * u) + .5; r.m.rotation.x += dt * 5; r.s.visible = u < 1; r.s.position.set(r.x, b.y + .06, r.z); r.s.scale.setScalar(1.7); if (u >= 1 && !r.done) { r.done = 1; scene.remove(r.m); r.s.visible = false; Fx.burst(r.x, b.y + .5, r.z, 12, ['#8b96a1', '#d6dde2'], 5, 5, .22); Sound.play('crate'); if (Math.hypot(p.x - r.x, p.z - r.z) < 1.9 && p.y < b.y + 2) hurt(p.x - r.x, p.z - r.z); } } for (let i = rocks.length; i--;) if (rocks[i].done) rocks.splice(i, 1);
  if (b.st === 'gone') return; if (D.boss) { b.st = 'gone'; b.g.visible = false; b.hands.forEach(h => h.h.visible = false); return; }
  let by = 4, tilt = 0; const face = Math.atan2(dx, dz); const rest = (h, y = 2.6) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), k = h.k * 4.6; h.p.x = damp(h.p.x, b.x + c * k + s * 1.6, 5, dt); h.p.z = damp(h.p.z, b.z - s * k + c * 1.6, 5, dt); h.p.y = damp(h.p.y, b.y + y + Math.sin(b.t * 2 + h.k) * .25, 5, dt); h.h.rotation.y = b.yaw; };
  if (b.st === 'sleep') { by = 1.6; tilt = .25; b.hands.forEach(h => rest(h, 1)); if (D.shard.length >= 4 && d < 15.5 && Math.abs(p.y - b.y) < 5 && !P.out) { b.st = 'wake'; b.t = 0; shake = .7; Sound.play('boss'); play('boss'); bossHud(); pop('岩の巨人 ゴロガン'); Input.rumble(500, .8); } }
  else if (d > 27) { bossReset(); play('field'); return; }
  else if (b.st === 'wake') { b.hands.forEach(h => rest(h)); if (b.t > 1.8) { b.st = 'idle'; b.t = 0; } }
  else if (b.st === 'idle') { b.yaw += angDiff(face, b.yaw) * dt * 3; b.hands.forEach(h => rest(h)); if (b.t > (rage ? .7 : 1.2)) { b.st = ['slam', 'rocks', 'slam', 'sweep'][b.next++ % 4]; b.t = 0; b.did = 0; b.hand = b.hands[dx * Math.cos(b.yaw) - dz * Math.sin(b.yaw) > 0 ? 1 : 0]; b.n = rage ? 2 : 1; } }
  else if (b.st === 'slam') {
    const h = b.hand, o = b.hands.find(q => q !== h), s = spots[0]; if (b.t < 1.15) { if (b.t < .8) { h.tx = p.x; h.tz = p.z; const e = Math.hypot(h.tx - A.x, h.tz - A.z); if (e > 16) { h.tx = A.x + (h.tx - A.x) * 16 / e; h.tz = A.z + (h.tz - A.z) * 16 / e; } } h.p.x = damp(h.p.x, h.tx, 9, dt); h.p.z = damp(h.p.z, h.tz, 9, dt); h.p.y = damp(h.p.y, b.y + 6.5, 7, dt); s.visible = true; s.position.set(h.tx, b.y + .06, h.tz); s.scale.setScalar(2.4); b.yaw += angDiff(face, b.yaw) * dt * 4; if (!o.stuck) rest(o); }
    else { if (!b.did) { h.p.y -= 42 * dt; h.p.x = h.tx; h.p.z = h.tz; if (h.p.y <= b.y + .9) { h.p.y = b.y + .9; b.did = 1; s.visible = false; h.stuck = rage ? 2.6 : 3; shake = .5; Sound.play('pound'); Input.rumble(200, .9); Fx.burst(h.p.x, b.y + .2, h.p.z, 20, ['#d6dde2', '#8b96a1'], 7, 4, .25); wave(h.p.x, h.p.z, 9); if (Math.hypot(p.x - h.p.x, p.z - h.p.z) < 2.4 && p.y < b.y + 2.6) hurt(p.x - h.p.x, p.z - h.p.z); } } else { if (b.n > 1 && b.t > 1.9) { b.n--; b.hand = o; b.t = 0; b.did = 0; return; } if (h.stuck <= 0) { b.st = 'idle'; b.t = 0; } } if (!o.stuck) rest(o); }
  } else if (b.st === 'rocks') { b.hands.forEach(h => rest(h, 5.5)); b.yaw += angDiff(face, b.yaw) * dt * 3; const n = rage ? 5 : 3; if (b.did < n && b.t > .5 + b.did * .32) { const i = b.did++, a = i * 2.4, q = i ? 2.6 : 0, x = p.x + Math.cos(a) * q, z = p.z + Math.sin(a) * q, m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1), mat('#7d8894', { flatShading: true })); m.position.set(x, b.y + 16, z); m.castShadow = true; scene.add(m); rocks.push({ x, z, t: 0, m, s: spots[i] }); } if (b.t > 3.6) { b.st = 'idle'; b.t = 0; } }
  else if (b.st === 'sweep') { const h = b.hand, o = b.hands.find(q => q !== h); rest(o); if (b.t < .9) { b.sa = face; b.sr = clamp(d, 5, 15); } const u = clamp((b.t - .9) / 1, 0, 1), a = b.sa + h.k * (1.3 - 2.6 * u), x = b.x + Math.sin(a) * b.sr, z = b.z + Math.cos(a) * b.sr; h.p.x = damp(h.p.x, x, 16, dt); h.p.z = damp(h.p.z, z, 16, dt); h.p.y = damp(h.p.y, b.y + .8, 8, dt); h.h.rotation.y = a; if (u > .02 && u < 1 && Math.hypot(p.x - h.p.x, p.z - h.p.z) < 1.8 && p.y < b.y + 1.7) hurt(p.x - h.p.x, p.z - h.p.z); if (b.t > 2.2) { b.st = 'idle'; b.t = 0; } }
  else if (b.st === 'down') { by = 2; tilt = .3; b.hands.forEach(h => { h.p.y = damp(h.p.y, b.y + .6, 6, dt); }); if (b.t > 4.6) { b.st = 'idle'; b.t = 0; b.stun = 0; wave(b.x, b.z, 13); Sound.play('boss'); shake = .4; } }
  else if (b.st === 'dead') { by = Math.max(-3, 2 - b.t * 1.4); b.b.rotation.z = Math.sin(b.t * 30) * .05; shake = Math.max(shake, .15); if (Math.random() < .3) Fx.burst(b.x + (Math.random() - .5) * 5, b.y + 2, b.z + (Math.random() - .5) * 5, 6, ['#48e6d0', '#d6dde2', '#ffe27a'], 5, 7, .28); b.hands.forEach(h => { h.p.y = damp(h.p.y, b.y - 2, 1, dt); }); if (b.t > 3) { D.boss = true; D.hp = D.max; store(); hud(); Sound.play('clear'); play('field'); setTimeout(ending, 1600); Fx.burst(b.x, b.y + 2, b.z, 60, ['#48e6d0', '#fff', '#ffe27a'], 9, 11, .3); } }
  b.hands.forEach(h => { h.stuck = Math.max(0, h.stuck - dt); }); b.b.position.y = damp(b.b.position.y, by + (b.st === 'idle' ? Math.sin(b.t * 2) * .15 : 0), 4, dt); b.b.rotation.x = damp(b.b.rotation.x, tilt, 5, dt); b.g.rotation.y = b.yaw; b.core.material.emissiveIntensity = b.st === 'down' ? 1.6 + Math.sin(b.t * 12) * .6 : .6;
  if (b.st !== 'dead' && d < 3.1 && p.y < b.y + 5) { p.x = b.x + dx / (d || 1) * 3.1; p.z = b.z + dz / (d || 1) * 3.1; }
}

// ================= 話す・ひろう・ほこら =================
let prompt = null;
function world(dt) {
  const p = P.pos; prompt = null; let bd = 2.3; const see = (x, z, y, label, f) => { const d = Math.hypot(x - p.x, z - p.z); if (d < bd && Math.abs(y - p.y) < 2) { bd = d; prompt = { label, f }; } };
  if (P.on && P.st === 'walk') { for (const f of folk) see(f.x, f.z, f.m.root.position.y, 'はなす', () => { const s = f.say(); if (s === 'shop') shop(); else { talk(f.name, s); if (f.name === '村長' && !D.met) { D.met = true; } } }); for (const s of signs) see(s.x, s.z, s.y, 'よむ', () => talk(s.name, s.say())); for (const c of chests) if (!D.chest.includes(c.id)) see(c.x, c.z, c.y, 'あける', () => openChest(c)); }
  if (prompt && Input.hit.talk) { Input.hit = {}; prompt.f(); return; }
  for (const c of chicks) if (!D.chick.includes(c.id) && Math.hypot(c.x - p.x, c.z - p.z) < 1.4 && Math.abs(ground(c.x, c.z) - p.y) < 2) { D.chick.push(c.id); Sound.play('check'); Fx.burst(c.x, p.y + .6, c.z, 16, ['#ffdb3d', '#fff'], 3, 5); if (D.chick.length === 5) { D.max++; D.hp = D.max; talk('はる', ['ひよこが5わ、ぜんぶ帰ってきた！', 'おれいに、わたしのたからものをあげる！', 'ハートの うつわが 1つ ふえた！']); } else pop(`ひよこを見つけた！（${D.chick.length} / 5）`); store(); hud(); }
  for (const s of shrines) if (!D.shard.includes(s.id) && isOpen(s.id) && Math.hypot(s.x - p.x, s.z - p.z) < 1.3 && Math.abs(s.y - p.y) < 2) claim(s);
  for (const i of items) { i.t += dt; const d = Math.hypot(i.p.x - p.x, i.p.y - p.y - .6, i.p.z - p.z); if (i.t > .45 && d < 3.4) i.p.lerp(new V3(p.x, p.y + .6, p.z), 1 - Math.exp(-9 * dt)); else { i.v.y -= 16 * dt; i.p.addScaledVector(i.v, dt); const g = Math.max(ground(i.p.x, i.p.z), -.3) + .25; if (i.p.y < g) { i.p.y = g; i.v.set(0, 0, 0); } } i.g.rotation.y += dt * 3; if (i.t > .45 && d < .8) { i.got = 1; if (i.kind === 'acorn') { D.acorn++; Sound.play('carrot'); } else { D.hp = Math.min(D.max, D.hp + 1); Sound.play('heart'); } hud(); } if (i.t > 25) i.got = 1; if (i.got) scene.remove(i.g); } for (let k = items.length; k--;) if (items[k].got) items.splice(k, 1);
  // 風の輪
  const on = Math.hypot(p.x - PLACE.tower.x, p.z - PLACE.tower.z) < 1.2 && P.on && p.y > PLACE.tower.y - 1; if (on && !ringRun && !D.rings) { ringRun = true; rings.forEach(r => r.got = false); Sound.play('check'); pop('輪を5つ くぐって、小島へとぼう！'); }
  if (ringRun) { for (const r of rings) if (!r.got && Math.abs(p.x - r.x) < .5 && Math.hypot(p.y + .7 - r.y, p.z - r.z) < 2.7) { r.got = true; const n = rings.filter(q => q.got).length; Sound.tone(440 * 2 ** (n / 5), .4, { vol: .3 }); Fx.burst(r.x, r.y, r.z, 14, ['#ffe27a', '#fff'], 4, 4); if (n === 5) { D.rings = true; ringRun = false; opened(1); } } if (ringRun && !on && (P.on || P.st !== 'walk') && Math.hypot(p.x - PLACE.tower.x, p.z - PLACE.tower.z) > 4.6) { ringRun = false; pop('とちゅうで おりてしまった。塔からもういちど！'); } }
  saveT += dt; if (saveT > 8 && P.on) { saveT = 0; store(); }
}
function openChest(c) { D.chest.push(c.id); Sound.play('medal'); Fx.burst(c.x, c.y + .8, c.z, 20, ['#ffd84a', '#fff'], 3, 6); let s; if (c.gift === 'power') { D.sword++; s = '剣のみがき粉だ！ 剣の力が上がった！'; } else if (c.gift === 'heart') { D.max++; D.hp = D.max; s = 'ハートのうつわだ！ ハートが1つふえた！'; } else if (c.gift === 'stam') { D.stam += 25; s = 'がんばりニンジンだ！ がんばりゲージがのびた！'; } else { D.acorn += c.gift; s = `どんぐりを ${c.gift}こ 見つけた！`; } hud(); store(); talk('宝箱', [s]); }
function claim(s) { D.shard.push(s.id); D.max++; D.hp = D.max; D.stam += 15; P.stam = D.stam; Sound.play('medal'); Input.rumble(300, .6); Fx.burst(s.x, s.y + 1.5, s.z, 40, [s.c, '#fff'], 6, 8, .22); store(); hud(); talk(s.name, ['「風のかけら」を手に入れた！', 'ハートが1つふえ、がんばりゲージものびた。この場所へは、地図からワープできるよ。', ...(D.shard.length === 4 ? ['4つのかけらがそろった！ 北東の「石の広場」の結界がとけた！'] : [`のこりのほこらは あと${4 - D.shard.length}つ。`])]); }

// ================= 毎フレームの見た目 =================
const O = new THREE.Object3D();
function animate(dt) {
  clock += dt; const t = clock, h = hero, v = P.vel, p = P.pos, sp = Math.hypot(v.x, v.z), title = GAME.mode === 'title', climb = P.st === 'climb', swim = P.st === 'swim', on = P.on && !climb && !swim; if (GAME.mode === 'play') { D.time += dt; D.t = (D.t + dt / DAY * (Math.sin(D.t * TAU) < 0 ? 1.7 : 1)) % 1; }
  h.root.position.copy(p); h.root.rotation.y = P.yaw; h.root.visible = !(P.inv > 0 && !P.dodge && !P.out && Math.sin(P.inv * 38) > .3); if (on) P.run += sp * dt * 2; const run = on ? clamp(sp / 5.6, 0, 1.4) : 0, sw = Math.sin(P.run) * (climb || swim ? .8 : run); P.sq = damp(P.sq || 0, 0, 9, dt); h.g.scale.set(1 - P.sq * .5, 1 + P.sq, 1 - P.sq * .5); h.g.position.y = on ? Math.abs(Math.cos(P.run)) * .09 * run : swim ? Math.sin(t * 3) * .06 : 0;
  P.swing = Math.max(0, (P.swing || 0) - dt / (P.combo === 2 ? .4 : .28)); const w = P.swing, dir = P.combo === 1 ? -1 : 1, sl = climb ? slope(p.x, p.z) : null;
  h.g.rotation.x = damp(h.g.rotation.x, P.out ? -1.5 : climb ? clamp(Math.atan(1 / sl.g) * .8, 0, .7) : swim ? .9 : P.glide ? .75 : on ? run * .16 : 0, 10, dt); h.g.rotation.y = w > 0 ? (P.combo === 2 ? (1 - w) * TAU : dir * (w * 2 - 1) * .9) : P.dodge ? P.dodge / .42 * TAU : damp(h.g.rotation.y % TAU, 0, 14, dt);
  h.legs.forEach((l, i) => l.rotation.x = damp(l.rotation.x, P.glide ? .5 : on || climb || swim ? (i ? 1 : -1) * sw : i ? .7 : -.5, 20, dt));
  h.arms.forEach((a, i) => { const k = i ? 1 : -1, s = i === 0 && w > 0; a.rotation.x = damp(a.rotation.x, s ? -1.5 : climb ? -2.5 + k * sw * .5 : swim ? -2 + k * sw : on ? -k * sw : 0, s ? 40 : 18, dt); a.rotation.z = damp(a.rotation.z, s ? 0 : k * (title ? (i ? 2.5 + Math.sin(t * 5) * .3 : .5) : climb ? .25 : on ? .45 : 1.5), 16, dt); });
  sword.visible = !climb && !swim && !P.glide; sword.rotation.x = w > 0 ? 1.4 : title ? -.9 : .5;
  h.ears.forEach((e, i) => { const k = i ? 1 : -1; e.rotation.x = damp(e.rotation.x, P.glide ? .05 : clamp(-.12 - sp * .05 + (on ? Math.sin(P.run * 2) * .1 * run : v.y * -.04), -1.15, .5) + Math.sin(t * 1.7 + i) * .05, 12, dt); e.rotation.z = damp(e.rotation.z, -k * (P.glide ? 1.25 + Math.sin(t * 9) * .14 : .16), 14, dt); e.scale.setScalar(damp(e.scale.x, P.glide ? 1.7 : 1, 12, dt)); });
  h.tail.rotation.x = .3 - Math.min(sp * .06, .5) + Math.sin(t * 7) * .08; slash.visible = w > .25; if (slash.visible) { slash.position.set(p.x, p.y + .75, p.z); slash.rotation.set(-Math.PI / 2, P.yaw - Math.PI / 2 + (P.combo === 2 ? (1 - w) * TAU : dir * (w - .5) * 1.6), .27); slash.material.opacity = w * .75; const q = P.combo === 2 ? 1.2 : 1; slash.scale.setScalar(q); }
  let y = ground(p.x, p.z); for (const s of around(p.x, p.z)) if (s.top <= p.y + .3 && s.top > y && inside(s, p.x, p.z, 0)) y = s.top; y = Math.max(y, 0); blob.visible = !climb && !swim && !on; blob.position.set(p.x, y + .06, p.z);
  Grass.step(p.x, p.z, t); Sky.step(title ? .12 : D.t, p, cam.position, t, scene); water.position.set(p.x, 0, p.z); waterTex.offset.set(p.x / 1000 * 110 + t * .05, -p.z / 1000 * 110 + t * .03); ticks.forEach(f => f(t, dt)); Fx.step(dt);
  shrines.forEach(s => { const d = D.shard.includes(s.id); s.orb.visible = !d; s.orb.rotation.y = t * 1.5; s.orb.position.y = 1.5 + Math.sin(t * 2) * .12; s.bar.visible = !d && !isOpen(s.id); s.beam.visible = !d; }); barrier.visible = D.shard.length < 4 && !D.boss; barrier.material.opacity = .22 + Math.sin(t * 2) * .06;
  rings.forEach(r => { r.m.visible = ringRun; r.m.material.color.set(r.got ? '#7de0ff' : '#ffe27a'); r.m.scale.setScalar(1 + Math.sin(t * 4 + r.x) * .03); }); plateTop.position.y = ringRun || D.rings ? .08 : .16; gems.forEach(g => g.c.rotation.y = t);
  chests.forEach(c => c.l.rotation.x = damp(c.l.rotation.x, D.chest.includes(c.id) ? -1.9 : 0, 7, dt)); chicks.forEach(c => { const b = D.chick.includes(c.id), x = b ? c.hx + Math.sin(t * .5 + c.id) * 1.4 : c.x + Math.sin(t * .7) * .5, z = b ? c.hz + Math.cos(t * .4 + c.id * 2) : c.z; c.m.root.position.set(x, ground(x, z) + Math.abs(Math.sin(t * 6 + c.id)) * .12, z); c.m.root.rotation.y = b ? t * .5 + c.id : Math.atan2(p.x - x, p.z - z); });
  folk.forEach((f, i) => { const d = Math.hypot(p.x - f.x, p.z - f.z), a = d < 7 ? Math.atan2(p.x - f.x, p.z - f.z) : Math.atan2(V.x - f.x, V.z + 6 - f.z); f.m.root.rotation.y += angDiff(a, f.m.root.rotation.y) * dt * 4; f.m.g.scale.y = 1 + Math.sin(t * 2.4 + i) * .02; });
  DRAFTS.forEach((d, i) => { const g = ground(d.x, d.z); for (let k = 0; k < 26; k++) { const u = (k * .37 + t * .32) % 1, a = k * 2.4 + t, r = d.r * (.3 + (k * 7 % 10) / 14); O.position.set(d.x + Math.cos(a) * r, g + u * (d.top - g), d.z + Math.sin(a) * r); O.rotation.set(0, 0, 0); O.scale.set(1, Math.sin(u * Math.PI), 1); O.updateMatrix(); wind.setMatrixAt(i * 26 + k, O.matrix); } }); wind.instanceMatrix.needsUpdate = true;
  mark.visible = !!(lockT && Input.lock && GAME.mode === 'play'); if (mark.visible) mark.position.set(lockT.x, lockT.y + lockT.h + .7 + Math.sin(t * 6) * .1, lockT.z); camera(dt);
}
function camGoal() {
  const tall = clamp(1.2 / cam.aspect, 1, 1.5), p = P.pos; if (GAME.mode === 'title') { const wide = cam.aspect > 1.1, a = calm ? 0 : Math.sin(clock * .2) * .16; return [new V3(p.x + .4 + Math.sin(a) * 6, p.y + 2.1, p.z + Math.cos(a) * 6 * tall), new V3(p.x - (wide ? 1.9 : 0), p.y + (wide ? 1.75 : 2.1), p.z)]; }
  const big = boss.st !== 'sleep' && boss.st !== 'gone', D0 = (P.glide ? 9 : big ? 10.5 : 7) * tall, y = p.y + 1.4, cp = Math.cos(camPitch), dx = Math.sin(camYaw) * cp, dy = Math.sin(camPitch), dz = Math.cos(camYaw) * cp; let r = D0;
  for (let k = 1; k <= 10; k++) { const u = D0 * k / 10, x = p.x + dx * u, yy = y + dy * u, z = p.z + dz * u; if (solids.some(s => (s.big || s.r > 1.6 && !s.dais) && yy < s.top + 1.5 && inside(s, x, z, .3))) { r = Math.max(1.6, u - .8); break; } }
  const c = new V3(p.x + dx * r, y + dy * r, p.z + dz * r); let lift = 0; for (let k = 2; k <= 8; k++) { const u = k / 8, x = lerp(p.x, c.x, u), z = lerp(p.z, c.z, u); lift = Math.max(lift, (Math.max(ground(x, z), 0) + .7 - lerp(y, c.y, u)) / u); } c.y += lift; return [c, new V3(p.x - Math.sin(camYaw) * .8, y + .2, p.z - Math.cos(camYaw) * .8)];
}
function snap() { const [a, b] = camGoal(); camPos.copy(a); camAt.copy(b); }
function camera(dt) { const [a, b] = camGoal(), k = GAME.mode === 'title' ? 3 : 11; camPos.lerp(a, 1 - Math.exp(-k * dt)); camAt.lerp(b, 1 - Math.exp(-k * 1.4 * dt)); camPos.y = Math.max(camPos.y, Math.max(ground(camPos.x, camPos.z), 0) + .5); cam.position.copy(camPos); if (shake > 0 && !calm) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; } shake = Math.max(0, shake - dt * 1.4); cam.lookAt(camAt); }
function look(dt) {
  const I = Input; camYaw += I.camX; camPitch = clamp(camPitch + I.camY, -.25, 1.25); if (I.hit.reset) { camYaw = P.yaw + Math.PI; camPitch = .32; }
  if (I.lock) { const p = P.pos; if (I.hit.lock || !lockT) { lockT = null; let m = 17; for (const t of targets()) if (!t.g) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < m) { m = d; lockT = t; } } } else { const n = targets().find(t => t.f ? t.f === lockT.f : t.hit && lockT.hit && !lockT.f && Math.hypot(t.x - lockT.x, t.z - lockT.z) < 3); lockT = n && Math.hypot(n.x - p.x, n.z - p.z) < 20 ? n : null; } const a = lockT ? Math.atan2(p.x - lockT.x, p.z - lockT.z) : I.hit.lock ? (P.al = P.yaw + Math.PI) : P.al ?? camYaw; camYaw += angDiff(a, camYaw) * (1 - Math.exp(-7 * dt)); } else { lockT = null; P.al = undefined; if (!I.camX && Math.abs(I.x) > .25 && P.st === 'walk') camYaw -= I.x * dt * .55; }
}

// ================= 画面 =================
const heart = on => `<svg viewBox="0 0 24 24" class="${on ? '' : 'off'}"><path d="M12 21C5 15.5 2 12 2 8a5.300 5.300 0 0 1 10-2.400A5.300 5.300 0 0 1 22 8c0 4-3 7.500-10 13z" fill="#ff4a5f"/></svg>`;
const acorn = '<svg viewBox="0 0 24 24"><path d="M5 10h14c0 6-4 10-7 12-3-2-7-6-7-12z" fill="#d18a3c"/><path d="M4 10c0-4 4-6 8-6s8 2 8 6z" fill="#8a5a38"/><path d="M11 1h2v4h-2z" fill="#8a5a38"/></svg>';
const shardI = (c, on) => `<svg viewBox="0 0 24 24" class="${on ? '' : 'off'}"><path d="M12 1l7 11-7 11-7-11z" fill="${c}"/><path d="M12 1l3 11-3 11-3-11z" fill="#fff" opacity=".45"/></svg>`;
const fmt = t => `${t / 3600 | 0}時間${(t / 60 | 0) % 60}分`.replace(/^0時間/, '');
function goalText() { return D.boss ? '島を自由に冒険しよう' : !D.met ? '北の村で、村長に話を聞こう' : D.shard.length < 4 ? `光の柱をめざして、風のかけらをあつめよう` : '北東の石の広場で、ゴロガンをたおそう'; }
function hud() { $('hp').innerHTML = Array.from({ length: D.max }, (_, i) => heart(i < D.hp)).join(''); $('hp').setAttribute('aria-label', `ハート ${D.hp} / ${D.max}`); $('coins').innerHTML = acorn + `<b>${D.acorn}</b>`; $('shards').innerHTML = shrines.map(s => shardI(s.c, D.shard.includes(s.id))).join(''); $('goal').textContent = goalText(); }
let popT; function pop(s) { $('pop').textContent = s; $('pop').classList.add('on'); clearTimeout(popT); popT = setTimeout(() => $('pop').classList.remove('on'), 2400); }
let wiping = false; function wipe(f) { if (wiping) return; wiping = true; $('wipe').classList.add('on'); setTimeout(() => { f(); setTimeout(() => { $('wipe').classList.remove('on'); wiping = false; }, 150); }, 480); }
const kbd = k => Input.label(k).map(s => `<kbd>${s}</kbd>`).join('');
const isTouch = () => Input.source === 'touch' || (coarse && !Input.pad);
function prompts() {
  const key = Input.source === 'key', tch = isTouch(); document.body.classList.toggle('touching', tch);
  const rows = tch ? [['スティック', '移動。崖はそのまま登れる'], ['ジャンプ', '空中でおし続けると滑空'], ['剣', 'こうげき'], ['ダッシュ', '走る'], ['画面をなぞる', 'カメラ']].map(r => [`<kbd>${r[0]}</kbd>`, r[1]]) : [[key ? '<kbd>WASD</kbd>' : '<kbd>左スティック</kbd>', '移動。崖はそのまま登れる'], [kbd('jump'), 'ジャンプ。空中でおし続けると滑空'], [kbd('sword'), '剣。3回つづけて回転ぎり'], [kbd('dash'), 'ダッシュ'], [kbd('talk'), '話す、開ける、崖から手をはなす'], [kbd('lock'), '注目。横にジャンプでかわす'], [key ? '<kbd>矢印</kbd>' : '<kbd>右スティック</kbd>', 'カメラ'], [kbd('map') + kbd('start'), '地図、ポーズ']];
  document.querySelectorAll('.how').forEach(e => e.innerHTML = rows.map(r => `<li><span>${r[0]}</span>${r[1]}</li>`).join('')); $('padmsg').textContent = Input.blocked ? 'この画面ではコントローラーが使えないみたい。キーボードかタッチで遊べるよ' : Input.pad ? 'コントローラー接続中' : tch ? 'コントローラーがおすすめ！' : 'コントローラーをつないで、どれかボタンをおしてね'; $('padmsg').classList.toggle('ok', !!Input.pad);
}
const panels = ['title', 'pause', 'mapp', 'shop', 'end'];
function show(id, focus) { panels.forEach(p => $(p).hidden = p !== id); $('hud').hidden = id === 'title' || id === 'mapp' || id === 'end'; $('touch').classList.toggle('live', !id); if (id) ($(focus) || $(id).querySelector('button:not(:disabled):not([hidden])'))?.focus({ preventScroll: true }); else document.activeElement?.blur?.(); }
function open(id, focus) { GAME.mode = 'panel'; GAME.panel = id; show(id, focus); }
function close() { GAME.mode = 'play'; show(null); Input.hit = {}; P.buf = 0; }
let lines = [], who = '', after = null; function talk(name, l, f) { GAME.mode = 'talk'; who = name; lines = [...l]; after = f; $('talk').hidden = false; $('touch').classList.remove('live'); nextLine(); }
function nextLine() { if (!lines.length) { $('talk').hidden = true; close(); hud(); const f = after; after = null; f && f(); return; } $('tname').textContent = who; $('ttext').textContent = lines.shift(); $('tnext').innerHTML = isTouch() ? 'タップでつづける' : kbd('talk') + 'つづける'; Sound.tone(520, .05, { type: 'square', vol: .05 }); }
const GOODS = [['heal', 'りんごパイ', 'ハートが全部もどる', 8], ['sword', '剣をみがく', '剣の力が上がる', 40], ['stam', 'がんばりニンジン', 'がんばりゲージがのびる', 25]];
function shop(id) { $('goods').innerHTML = GOODS.map(([k, n, d, c]) => { const sold = k === 'sword' && D.sword >= 3 || k === 'stam' && D.stam >= 225 || k === 'heal' && D.hp >= D.max; return `<button id="g-${k}" data-k="${k}" ${sold || D.acorn < c ? 'disabled' : ''}><strong>${n}</strong><span>${sold ? (k === 'heal' ? '今はげんき' : '売り切れ') : d}</span><b>${acorn}${c}</b></button>`; }).join(''); $('purse').innerHTML = acorn + D.acorn; open('shop', id && !$(id)?.disabled ? id : 'bye'); }
$('goods').onclick = e => { const b = e.target.closest('button'), g = b && GOODS.find(q => q[0] === b.dataset.k); if (!g || D.acorn < g[3]) return; D.acorn -= g[3]; if (g[0] === 'heal') D.hp = D.max; if (g[0] === 'sword') D.sword++; if (g[0] === 'stam') { D.stam += 25; P.stam = D.stam; } Sound.play('heart'); hud(); store(); shop(b.id); }; $('bye').onclick = close;
const pct = v => (v / SIZE + .5) * 100 + '%';
function mapPanel() {
  const c = $('mapc'); c.width = c.height = 320; c.getContext('2d').drawImage(mapImg, 0, 0); const pin = (x, z, h, cl, tag = 'i', at = '') => `<${tag} class="${cl}" style="left:${pct(x)};top:${pct(z)}" ${at}>${h}</${tag}>`;
  $('pins').innerHTML = pin(V.x, V.z, '村', 'pin', 'button', 'data-w="v" aria-label="そよかぜ村へワープ"') + shrines.map(s => { const d = D.shard.includes(s.id); return pin(s.x, s.z, shardI(s.c, 1), d ? 'pin' : 'todo', d ? 'button' : 'i', d ? `data-w="${s.id}" aria-label="${s.name}へワープ"` : ''); }).join('') + pin(PLACE.arena.x, PLACE.arena.z, D.boss ? '' : '!', D.boss ? '' : 'todo b') + pin(P.pos.x, P.pos.z, `<svg viewBox="0 0 24 24" style="transform:rotate(${180 - P.yaw * 180 / Math.PI}deg)"><path d="M12 1l8 21-8-5-8 5z" fill="#ff5a36" stroke="#fff" stroke-width="2"/></svg>`, 'me');
  $('mlist').innerHTML = `<p>${goalText()}</p><ul><li>風のかけら <b>${D.shard.length} / 4</b></li><li>宝箱 <b>${D.chest.length} / ${CHESTS.length}</b></li><li>まいごのひよこ <b>${D.chick.length} / 5</b></li><li>剣の力 <b>${D.sword}</b></li><li>冒険した時間 <b>${fmt(D.time)}</b></li></ul>`; open('mapp', 'mback');
}
$('pins').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (boss.st !== 'sleep' && boss.st !== 'gone') { pop('今はワープできない！'); return; } const w = b.dataset.w, s = shrines[w]; Sound.play('pad'); wipe(() => { place(s ? s.x : V.x, s ? s.z + 3.4 : V.z + 8, Math.PI); camYaw = 0; ringRun = false; snap(); close(); store(); }); };
$('mback').onclick = $('resume').onclick = close; $('mbtn').onclick = () => GAME.mode === 'play' && mapPanel(); $('pbtn').onclick = () => pause();
function pause() { if (GAME.mode === 'play' && !P.out && !wiping) { store(); open('pause', 'resume'); } }
$('quit').onclick = () => { store(); wipe(title); };
function ending() { $('es').innerHTML = `<p>岩の巨人はしずまり、島に風がもどった。<br>風車が、いきおいよく回りはじめる。</p><ul><li>冒険した時間 <b>${fmt(D.time)}</b></li><li>宝箱 <b>${D.chest.length} / ${CHESTS.length}</b></li><li>まいごのひよこ <b>${D.chick.length} / 5</b></li></ul>`; open('end', 'more'); } $('more').onclick = close;
function title() { hasSave = hasSave || D.met || D.time > 5; bossReset(); GAME.mode = 'title'; const T = PLACE.start; place(T.x, T.z, .2); P.safe = null; $('cont').hidden = !hasSave; $('talk').hidden = true; show('title', hasSave ? 'cont' : 'new'); prompts(); snap(); play('field'); }
function begin(fresh) { if (fresh) { D = FRESH(); foes.forEach(f => { f.dead = 0; f.hp = f.hp0; f.st = 'idle'; f.pos.set(f.hx, ground(f.hx, f.hz), f.hz); f.m.root.visible = true; f.m.root.scale.setScalar(f.kind === 'jelly' ? 1.25 : 1); }); boss.g.visible = true; boss.hands.forEach(h => h.h.visible = true); } gemStep = 0; gems.forEach(g => g.on = false); gemLook(); ringRun = false; bossReset(); D.hp = D.hp || D.max; place(D.x, D.z, Math.PI); camYaw = 0; camPitch = .32; hasSave = true; snap(); hud(); close(); play('field'); if (fresh) { store(); setTimeout(() => pop('光の柱と地図をたよりに、島をめぐろう'), 900); } }
$('cont').onclick = () => { Sound.init(); wipe(() => begin(false)); }; let sure = false; $('new').onclick = () => { Sound.init(); if (hasSave && !sure) { sure = true; $('new').textContent = '記録を消してはじめる？'; return; } sure = false; wipe(() => { begin(true); $('new').textContent = 'はじめから'; }); };
document.querySelectorAll('.snd').forEach(b => b.onclick = () => { Sound.init(); const on = Sound.toggle(); document.querySelectorAll('.snd').forEach(q => q.textContent = on ? '音：オン' : '音：オフ'); }); $('talk').onclick = () => GAME.mode === 'talk' && nextLine();
GAME.padLost = () => { if (GAME.mode === 'play') { pause(); pop('コントローラーが切れたよ'); } }; document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); Sound.ctx?.suspend(); } else Sound.ctx?.resume(); });
function menuNav() {
  if (wiping) return; const id = panels.find(p => !$(p).hidden); if (!id) return; const bs = [...$(id).querySelectorAll('button:not(:disabled):not([hidden])')], a = document.activeElement, i = bs.indexOf(a);
  if (Input.nav && Input.source !== 'touch') { if (i < 0) bs[0]?.focus(); else { const r = a.getBoundingClientRect(), D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[Input.nav]; let best, bd = 1e9; for (const b of bs) { if (b === a) continue; const q = b.getBoundingClientRect(), x = q.left + q.width / 2 - r.left - r.width / 2, y = q.top + q.height / 2 - r.top - r.height / 2, al = x * D[0] + y * D[1], of = Math.abs(x * D[1]) + Math.abs(y * D[0]); if (al > 6 && al + of * 2 < bd) { bd = al + of * 2; best = b; } } if (best) { best.focus(); Sound.tone(700, .06, { type: 'square', vol: .06 }); } } }
  if (Input.hit.ok) { Sound.init(); (i < 0 ? bs[0] : a)?.click(); Input.hit = {}; }
}
let mmT = 0; function overlay(dt) {
  const pr = GAME.mode === 'play' && prompt; $('ask').hidden = !pr; if (pr) $('ask').innerHTML = (isTouch() ? '' : kbd('talk')) + pr.label; $('tbtn').hidden = !pr;
  const full = P.stam >= D.stam, s = $('stam'); s.hidden = full || GAME.mode !== 'play'; if (!s.hidden) { const q = new V3(P.pos.x, P.pos.y + 1.5, P.pos.z).project(cam); s.style.left = (q.x + 1) * 50 + '%'; s.style.top = (1 - q.y) * 50 + '%'; const a = P.stam / D.stam * 100; s.style.setProperty('--a', a + '%'); s.classList.toggle('low', P.tired || a < 25); }
  if ((mmT -= dt) < 0 && GAME.mode === 'play') { mmT = .06; const c = $('mini'), g = c.getContext('2d'), k = 2.4, n = 150, px = P.pos.x, pz = P.pos.z; g.fillStyle = '#3aa0cf'; g.fillRect(0, 0, n, n); g.save(); g.translate(n / 2 - (px + 160) * k * 1, n / 2 - (pz + 160) * k); g.drawImage(mapImg, 0, 0, 320 * k, 320 * k); g.restore(); const dot = (x, z, c2, r) => { let dx = (x - px) * k, dz = (z - pz) * k; const l = Math.hypot(dx, dz), m = n / 2 - 10; if (l > m) { dx *= m / l; dz *= m / l; } g.beginPath(); g.arc(n / 2 + dx, n / 2 + dz, r, 0, TAU); g.fillStyle = c2; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); }; if (!D.met) dot(folk[0].x, folk[0].z, '#7c6fd0', 7); shrines.forEach(q => D.shard.includes(q.id) || dot(q.x, q.z, q.c, 6)); if (D.shard.length > 3 && !D.boss) dot(PLACE.arena.x, PLACE.arena.z, '#ff3b2f', 7); g.save(); g.translate(n / 2, n / 2); g.rotate(Math.PI - P.yaw); g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fillStyle = '#ff5a36'; g.fill(); g.strokeStyle = '#fff'; g.stroke(); g.restore(); }
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
let last = 0, acc = 0;
function sim(dt) { acc = Math.min(acc + dt, .1); while (acc >= STEP) { acc -= STEP; if (freeze > 0) { freeze -= STEP; continue; } if (GAME.mode !== 'play') continue; pstep(STEP); fstep(STEP); bstep(STEP); if (!P.out) world(STEP); if (GAME.mode === 'play') Object.assign(Input.hit, { jump: false, sword: false, talk: false }); } }
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000 || 0, .1); last = now; if (GAME.manual) return; Input.poll(dt); const h = Input.hit;
  if (GAME.mode === 'play') { if (h.start) pause(); else if (h.map && !P.out && !wiping) mapPanel(); else { look(dt); sim(dt); } }
  else if (GAME.mode === 'talk') { if (h.talk || h.ok || h.sword) { Input.hit = {}; nextLine(); } }
  else { if (GAME.mode === 'panel' && !wiping && GAME.panel !== 'end' && (h.start || h.map)) close(); else menuNav(); }
  if (GAME.mode !== 'panel') animate(dt); overlay(dt); renderer.render(scene, cam);
}
Object.assign(GAME, { sim, look, place, begin, foes, shrines, rings, gems, boss, chests, chicks, folk, DRAFTS, hud, snap, draw() { animate(1 / 30); overlay(.1); renderer.render(scene, cam); }, view(y, p) { camYaw = y; camPitch = p; snap(); }, get yaw() { return camYaw; }, targets, info: () => renderer.info.render, nextLine });
Input.setup(prompts); resize(); prompts(); title();
const hot = window.claude?.hot; hot?.snapshot?.(() => { store(); return { D, play: GAME.mode !== 'title' }; }); hot?.ready?.(d => { const s = d && d.play && fix(d.D); if (s) { D = s; begin(false); pause(); } });
requestAnimationFrame(frame);
