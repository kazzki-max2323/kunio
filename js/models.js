// 見た目まわり：素材、主人公、敵、地形パーツ
'use strict';
const V3 = THREE.Vector3;
const mats = {};
function mat(c, o) { const k = c + (o ? JSON.stringify(o) : ''); return mats[k] || (mats[k] = new THREE.MeshLambertMaterial({ color: c, ...o })); }
const G = {
  ball: new THREE.SphereGeometry(1, 24, 18), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 28),
  cone: new THREE.ConeGeometry(1, 1, 20), spike: new THREE.ConeGeometry(1, 1, 8), torus: new THREE.TorusGeometry(1, .28, 12, 28), cap: new THREE.CapsuleGeometry(1, 1.4, 8, 18)
};
function part(parent, geo, m, x, y, z, sx, sy = sx, sz = sx) {
  const e = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  e.position.set(x, y, z); e.scale.set(sx, sy, sz); e.castShadow = true; e.receiveShadow = true; parent.add(e); return e;
}
function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }

function canvasTex(size, draw, rep) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (rep) t.repeat.set(rep, rep); return t;
}
const checker = (a, b) => canvasTex(64, (g, s) => { g.fillStyle = a; g.fillRect(0, 0, s, s); g.fillStyle = b; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); }, .25);
const bricks = (a, b) => canvasTex(128, (g, s) => {
  g.fillStyle = b; g.fillRect(0, 0, s, s); g.fillStyle = a;
  for (let r = 0; r < 4; r++) for (let i = -1; i < 3; i++) { g.beginPath(); g.roundRect(i * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 26, 7); g.fill(); }
}, .25);

// 角のまるい板。上面が y=0、下へ h
function slabGeo(w, l, h, r = .5, b = .12) {
  r = Math.min(r, w / 2 - .01, l / 2 - .01);
  const x = w / 2 - b, y = l / 2 - b, q = Math.max(r - b, .02), s = new THREE.Shape();
  s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.quadraticCurveTo(x, -y, x, -y + q); s.lineTo(x, y - q); s.quadraticCurveTo(x, y, x - q, y);
  s.lineTo(-x + q, y); s.quadraticCurveTo(-x, y, -x, y - q); s.lineTo(-x, -y + q); s.quadraticCurveTo(-x, -y, -x + q, -y);
  return extr(s, h, b);
}
function discGeo(r, h, b = .12) { const s = new THREE.Shape(); s.absarc(0, 0, r - b, 0, TAU); return extr(s, h, b, 40); }
function extr(s, h, b, seg = 5) {
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: seg });
  g.rotateX(-Math.PI / 2); g.translate(0, b - h, 0); return g;
}

function eyes(g, y, z, gap, s, white) {
  for (const k of [-1, 1]) {
    if (white) part(g, G.ball, '#ffffff', k * gap, y, z, s * 1.5, s * 1.9, s * .7);
    part(g, G.ball, '#20182b', k * gap * (white ? .85 : 1), y, z + s * (white ? .55 : 0), s, s * 1.45, s * .55);
    part(g, G.ball, mat('#ffffff', { emissive: '#ffffff' }), k * gap * (white ? .85 : 1) + s * .3, y + s * .6, z + s * (white ? 1 : .45), s * .32);
  }
}

// 主人公ミミまる。正面は +z
function makeHero() {
  const root = new THREE.Group(), g = group(root), H = { root, g };
  const fur = '#fff4e6', vest = '#0f9f98', scarf = '#ff5a36', shoe = '#ffc22e';
  H.body = group(g, 0, .5, 0);
  part(H.body, G.ball, fur, 0, 0, 0, .31, .34, .28); part(H.body, G.ball, vest, 0, -.05, -.015, .335, .29, .3);
  part(H.body, G.ball, fur, 0, .02, .19, .17, .2, .13);
  part(H.body, G.ball, '#ffffff', 0, -.12, -.33, .12);
  part(H.body, G.torus, scarf, 0, .26, 0, .2, .2, .3).rotation.x = Math.PI / 2;
  H.tail = group(H.body, .08, .26, -.2); part(H.tail, G.box, scarf, 0, -.02, -.24, .15, .05, .46);
  H.head = group(g, 0, 1.0, 0);
  part(H.head, G.ball, fur, 0, 0, 0, .37, .34, .34); part(H.head, G.ball, '#ffffff', 0, -.1, .22, .19, .13, .15);
  part(H.head, G.ball, '#ff7f8f', 0, -.03, .37, .05, .038, .035);
  for (const k of [-1, 1]) part(H.head, G.ball, '#ffb6ad', k * .23, -.1, .245, .065, .045, .04);
  eyes(H.head, .05, .315, .135, .055);
  H.ears = [-1, 1].map(k => {
    const e = group(H.head, k * .15, .25, -.03); e.rotation.z = -k * .16;
    part(e, G.ball, fur, 0, .3, 0, .105, .36, .075); part(e, G.ball, '#ffb0a6', 0, .3, .045, .06, .27, .045);
    const tip = group(e, 0, .56, 0); part(tip, G.ball, vest, 0, .04, 0, .082, .1, .066); return e;
  });
  H.arms = [-1, 1].map(k => { const a = group(g, k * .28, .64, 0); a.rotation.z = k * .5; part(a, G.ball, fur, 0, -.13, 0, .085, .18, .085); part(a, G.ball, '#ffffff', 0, -.29, 0, .105); return a; });
  H.legs = [-1, 1].map(k => { const a = group(g, k * .15, .3, 0); part(a, G.ball, fur, 0, -.08, 0, .1, .16, .1); part(a, G.ball, shoe, 0, -.21, .06, .125, .095, .2); return a; });
  return H;
}

function makeJelly(color = '#e85aa8', king) {
  const r = new THREE.Group(), g = group(r);
  part(g, G.ball, mat(color, { transparent: true, opacity: .9 }), 0, .4, 0, .55, .48, .55);
  part(g, G.ball, mat('#ffffff', { transparent: true, opacity: .55 }), -.2, .68, .22, .12, .07, .08);
  eyes(g, .45, .47, .17, .075, true);
  part(g, G.ball, '#5b1440', 0, .24, .5, .09, king ? .03 : .055, .04);
  if (king) {
    const c = group(g, 0, .86, 0); part(c, G.cyl, '#ffc928', 0, 0, 0, .3, .14, .3);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; part(c, G.cone, '#ffc928', Math.sin(a) * .24, .15, Math.cos(a) * .24, .08, .22, .08); part(c, G.ball, '#ff4a3d', Math.sin(a) * .24, .27, Math.cos(a) * .24, .045); }
    for (const k of [-1, 1]) part(g, G.box, '#5b1440', k * .17, .63, .5, .2, .04, .05).rotation.z = k * .4;
  }
  return { root: r, g };
}
function makeSpiky() {
  const r = new THREE.Group(), g = group(r, 0, .42, 0);
  part(g, G.ball, '#3e4a8c', 0, 0, 0, .4);
  for (let i = 0; i < 26; i++) {
    const y = 1 - (i + .5) * 2 / 26, a = i * 2.4, s = Math.sqrt(1 - y * y), d = new V3(Math.cos(a) * s, y, Math.sin(a) * s);
    if (d.z > .72 && Math.abs(d.y) < .6) continue;
    const m = part(g, G.spike, '#ffd34a', d.x * .47, d.y * .47, d.z * .47, .085, .3, .085); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d);
  }
  eyes(g, .06, .34, .14, .065, true);
  return { root: r, g };
}
function carrotParts(gold) {
  const g = new THREE.Group(), m = gold ? mat('#ffc61a', { emissive: '#a35c00' }) : '#ff7a1c', leaf = gold ? mat('#fff0a0', { emissive: '#a07800' }) : '#3fb548';
  const b = part(g, G.cone, m, 0, -.06, 0, .2, .62, .2); b.rotation.x = Math.PI; part(g, G.ball, m, 0, .24, 0, .2, .1, .2);
  for (const k of [-1, 0, 1]) { const l = part(g, G.ball, leaf, k * .09, .42, 0, .05, .17, .05); l.rotation.z = -k * .5; }
  g.traverse(o => o.castShadow = !!gold); return g;
}
function makeTree(s) {
  const g = new THREE.Group(); part(g, G.cyl, '#9a6238', 0, .8, 0, .24, 1.6, .24);
  part(g, G.ball, '#3fa845', 0, 2.3, 0, 1.15, 1.05, 1.15); part(g, G.ball, '#55c04a', .35, 2.9, .2, .8, .75, .8); part(g, G.ball, '#4ab347', -.5, 2.7, .3, .7, .65, .7);
  for (const [x, y, z] of [[.6, 2.1, .95], [-.5, 2.5, .95], [.2, 2.95, .98]]) part(g, G.ball, '#ff5a4d', x, y, z, .13);
  g.scale.setScalar(s); return g;
}
function makePine(s) {
  const g = new THREE.Group(); part(g, G.cyl, '#6b4a44', 0, .4, 0, .2, .8, .2);
  for (let i = 0; i < 3; i++) { part(g, G.cone, '#1f7a6a', 0, 1.3 + i * .75, 0, 1.05 - i * .24, 1.3, 1.05 - i * .24); part(g, G.cone, '#f5fbff', 0, 1.62 + i * .75, 0, .57 - i * .13, .7, .57 - i * .13); }
  part(g, G.ball, mat('#ffe066', { emissive: '#d99a00' }), 0, 3.55, 0, .14); g.scale.setScalar(s); return g;
}
