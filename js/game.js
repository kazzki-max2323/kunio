// ゲーム本体
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const R = .38, H = 1.25, STEP = 1 / 120;
const WALK = 5.6, DASH = 8.6, JUMP = 11.4;

const view = $('view');
const coarse = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const cam = new THREE.PerspectiveCamera(48, 1, .1, 420);
const shared = new Set(Object.values(G)); // 使い回す形はコースを切り替えても捨てない
let scene, sun, W; // W = いまのコースの中身

// ---- セーブ（この端末のブラウザだけ） ----
const save = { open: 1, medals: [[], [], []], best: [0, 0, 0] };
try { const s = JSON.parse(localStorage.getItem('mimimaru3d') || 'null'); if (s && Array.isArray(s.medals)) Object.assign(save, s); } catch (e) { }
const store = () => { try { localStorage.setItem('mimimaru3d', JSON.stringify(save)); } catch (e) { } };

const P = { pos: new V3(), vel: new V3(), yaw: Math.PI, hp: 3, inv: 0 };
const GAME = window.GAME = { mode: 'title', lv: 0, coins: 0, lives: 5, time: 0, medals: new Set(), P, god: false, get W() { return W; } };
let hero, blob, camYaw = 0, camPos = new V3(), camAt = new V3(), shake = 0, clock = 0, freeze = 0;

// ================= コースを組み立てる =================
function build(i) {
  if (scene) scene.traverse(o => { if (o.isMesh && !shared.has(o.geometry)) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
  if (W) W.tex.forEach(t => t.dispose());
  const L = LEVELS[i], T = L.theme;
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(T.fog, 45, 150);
  W = { solids: [], foes: [], coins: [], medals: [], checks: [], pads: [], bars: [], rollers: [], waves: [], ticks: [], items: [], t: 0, floorY: T.floorY, tex: [], goal: null, boss: null, spawn: new V3(0, 0, 3), cp: -1 };
  const topT = checker(...T.top), sideT = bricks(...T.side), iceT = checker('#a9e6ff', '#8fd8fb'); W.tex.push(topT, sideT, iceT);
  const mTop = new THREE.MeshLambertMaterial({ map: topT }), mSide = new THREE.MeshLambertMaterial({ map: sideT }), mIce = new THREE.MeshPhongMaterial({ map: iceT, shininess: 90, specular: '#88bbff' });

  scene.add(new THREE.HemisphereLight(...T.hemi));
  sun = new THREE.DirectionalLight(...T.sun); sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 24, bottom: -20, near: 1, far: 80 }); scene.add(sun, sun.target);
  scenery(T, i);

  const add = (s, g) => { s.g = g; s.dx = s.dy = s.dz = 0; g.position.set(s.x, s.top, s.z); scene.add(g); W.solids.push(s); return s; };
  const block = (s, o = {}) => {
    const h = o.h || s.top - T.floorY + 2, g = new THREE.Group(), cap = Math.min(.55, h * .5);
    const m = (geo, mt, y) => { const e = new THREE.Mesh(geo, mt); e.position.y = y; e.castShadow = e.receiveShadow = true; g.add(e); };
    if (s.r) { m(discGeo(s.r, cap), o.ice ? mIce : mTop, 0); m(discGeo(s.r - .15, h - cap + .2, .05), mSide, .2 - cap); }
    else { m(slabGeo(s.w, s.l, cap), o.ice ? mIce : mTop, 0); m(slabGeo(s.w - .3, s.l - .3, h - cap + .2, .4, .05), mSide, .2 - cap); }
    return add(Object.assign(s, { h, ice: o.ice }), g);
  };
  const plank = (s, c, trim) => { // 動く床や落ちる床の見た目
    const g = new THREE.Group(), a = new THREE.Mesh(slabGeo(s.w, s.l, .5, .35), mat(c)), b = new THREE.Mesh(slabGeo(s.w - .7, s.l - .7, .1, .25, .04), mat(trim));
    b.position.y = .03; a.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b); return add(Object.assign(s, { h: .5 }), g);
  };
  const plants = [];
  const cyl = (x, d, y, r, h) => W.solids.push({ x, z: -d, r, top: y + h, h, dx: 0, dy: 0, dz: 0, hidden: true });
  const api = {
    B(x, d, w, l, top, o) { const s = block({ x, z: -d, w, l, top }, o); if (!o && T.plant && w > 5) plants.push(s); return s; },
    C(x, d, r, top, o) { return block({ x, z: -d, r, top }, o); },
    M(x, d, w, l, top, o) {
      const s = plank({ x, z: -d, w, l, top, ice: o.ice }, o.ice ? '#7fd4f7' : '#2f7de0', o.ice ? '#c8f1ff' : '#ffd23e'), b = { x, y: top, z: -d };
      s.move = t => { const k = Math.sin(t * TAU / o.period + (o.ph || 0)); s.x = b.x + (o.ax || 0) * k; s.top = b.y + (o.ay || 0) * k; s.z = b.z - (o.ad || 0) * k; }; return s;
    },
    F(x, d, w, l, top) { const s = plank({ x, z: -d, w, l, top }, '#f2a33c', '#c9621f'); s.fall = { y: top, t: 0 }; return s; },
    P(x, d, w, l, top, ph) {
      const s = { x, z: -d, w, l, top: 0, h: 2.6, press: true }, g = new THREE.Group();
      const a = new THREE.Mesh(slabGeo(w, l, 2.6, .2), mat('#6e7b95')), b = new THREE.Mesh(slabGeo(w + .1, l + .1, .5, .2), mat('#ffc928')); a.castShadow = b.castShadow = true; b.position.y = -2.1; g.add(a, b);
      for (const k of [-1, 1]) part(g, G.ball, '#ff4a3d', k * w * .22, -1.1, l / 2, .32, .32, .16);
      add(s, g); s.move = t => {
        const u = (t + ph * 1.15) % 3.4, k = u < 1.5 ? 1 : u < 1.7 ? 1 - ((u - 1.5) / .2) ** 2 : u < 2.3 ? 0 : (u - 2.3) / 1.1;
        s.top = top + 2.6 + .02 + k * 3.6; g.position.x = s.x + (u > 1.1 && u < 1.5 ? Math.sin(u * 90) * .05 : 0);
        if (u >= 1.7 && s.u < 1.7 && P.pos.distanceTo(g.position) < 9) { shake = Math.max(shake, .2); if (GAME.mode === 'play') Sound.play('pound'); } s.u = u;
      }; return s;
    },
    crate(x, y, d, gift) {
      const s = { x, z: -d, w: 1.2, l: 1.2, top: y + 1.2, h: 1.2, crate: true, gift }, g = new THREE.Group();
      const a = new THREE.Mesh(slabGeo(1.2, 1.2, 1.2, .16), mat(gift ? '#ff6f91' : '#ffb02e')); a.castShadow = a.receiveShadow = true; g.add(a);
      for (const r of [0, 1]) { const b = part(g, G.box, '#fff6df', 0, -.6, 0, .22, 1.22, 1.23); b.rotation.y = r * Math.PI / 2; }
      add(s, g);
    },
    line(x1, y, d1, x2, d2, n) { for (let k = 0; k < n; k++) { const u = n > 1 ? k / (n - 1) : 0; coin(lerp(x1, x2, u), y, lerp(d1, d2, u)); } },
    ring(x, d, y, r, n) { for (let k = 0; k < n; k++) coin(x + Math.sin(k * TAU / n) * r, y, d + Math.cos(k * TAU / n) * r); },
    medal(x, y, d) { const g = carrotParts(true); g.scale.setScalar(1.35); const id = W.medals.length; g.position.set(x, y + 1.1, -d); const halo = part(g, G.torus, mat('#fff3a8', { transparent: true, opacity: .55, emissive: '#c99a00' }), 0, .02, 0, .62, .62, .15); halo.castShadow = false; if (GAME.medals.has(id) || save.medals[i].includes(id)) g.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .4; } }); scene.add(g); W.medals.push({ g, id, y: y + 1.1, got: GAME.medals.has(id) }); g.visible = !GAME.medals.has(id); },
    jelly(x, d, y) { foe('jelly', x, y, d); }, spiky(x, d, y) { foe('spiky', x, y, d); },
    check(x, d, y) {
      const g = group(scene, x, y, -d); part(g, G.cyl, '#f3f0ff', 0, 1.2, 0, .07, 2.4, .07); part(g, G.ball, '#ffc928', 0, 2.45, 0, .16); part(g, G.cyl, '#8a8fae', 0, .08, 0, .4, .16, .4);
      const f = group(g, 0, 1.95, 0), fl = part(f, G.box, new THREE.MeshLambertMaterial({ color: '#9aa0bb' }), .5, 0, 0, .95, .62, .06); W.checks.push({ pos: new V3(x, y, -d), f, fl, on: false });
    },
    pad(x, d, y) { const g = group(scene, x, y, -d); part(g, G.cyl, '#ffffff', 0, .22, 0, .42, .44, .42); const c = part(g, G.ball, '#ff4f5e', 0, .42, 0, .95, .36, .95); for (const [a, b] of [[.4, .3], [-.45, .2], [0, -.5], [.1, .62], [-.3, .65]]) part(c, G.ball, '#ffffff', a, .8 - Math.hypot(a, b) * .25, b, .17, .12, .17); W.pads.push({ pos: new V3(x, y, -d), c, k: 0 }); },
    bar(x, d, y, len, sp, n = 1) {
      const g = group(scene, x, y, -d); part(g, G.cyl, '#584a68', 0, .4, 0, .42, .8, .42); part(g, G.ball, '#ffc928', 0, .85, 0, .34); cyl(x, d, y, .42, 1);
      const arm = group(g, 0, .5, 0); for (let q = 0; q < n; q++) { const a = group(arm); a.rotation.y = q * Math.PI; const c = part(a, G.cyl, mat('#ff6a2a', { emissive: '#8a1c00' }), 0, 0, len / 2, .2, len, .2); c.rotation.x = Math.PI / 2; part(a, G.ball, mat('#ffd84a', { emissive: '#c04a00' }), 0, 0, len, .32); }
      W.bars.push({ x, y, z: -d, len, sp, n, arm, a: 0 });
    },
    roller(x, d1, d2, y, ph) { const g = group(scene, x, y + .85, -d1), m = part(g, G.ball, '#eef6ff', 0, 0, 0, .85); for (let k = 0; k < 7; k++) part(m, G.ball, '#c9dcf7', Math.sin(k * 2.4) * .8, Math.cos(k * 1.9) * .75, Math.sin(k * 4) * .5, .26); W.rollers.push({ g, m, x, y, z1: -d1, z2: -d2, ph }); },
    tree(x, d, y, s = 1) { const g = makeTree(s); g.position.set(x, y, -d); scene.add(g); cyl(x, d, y, .3 * s, 3.2 * s); },
    pine(x, d, y, s = 1) { const g = makePine(s); g.position.set(x, y, -d); scene.add(g); cyl(x, d, y, .35 * s, 3.3 * s); },
    torch(x, d, y) { const g = group(scene, x, y, -d); part(g, G.cyl, '#4b3a52', 0, .6, 0, .16, 1.2, .16); part(g, G.cyl, '#ffc928', 0, 1.2, 0, .3, .18, .3); const f = part(g, G.cone, mat('#ffb02e', { emissive: '#ff5a00' }), 0, 1.65, 0, .24, .8, .24); f.castShadow = false; W.ticks.push(t => { f.scale.y = .8 + Math.sin(t * 11 + x * 3) * .14; f.scale.x = f.scale.z = .24 + Math.sin(t * 8 + d) * .03; }); cyl(x, d, y, .25, 1.4); },
    goal(x, d, y) { goal(x, y, d); },
    boss(x, d, y) { const m = makeJelly('#a93fd1', true); m.root.scale.setScalar(4.2); m.root.position.set(x, y, -d); scene.add(m.root); W.boss = { m, pos: m.root.position, home: new V3(x, y, -d), y, hp: 3, st: 'sleep', t: 0, inv: 0, vy: 0, s: 4.2 }; }
  };
  L.build(api);
  buildCoins(); plant(plants, T);
  blob = new THREE.Mesh(new THREE.CircleGeometry(.5, 28), new THREE.MeshBasicMaterial({ color: '#0a1024', transparent: true, opacity: .38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); blob.rotation.x = -Math.PI / 2; blob.renderOrder = 2; scene.add(blob);
  hero = makeHero(); hero.root.scale.setScalar(1.02); scene.add(hero.root);
  Fx.init(); moveWorld(0);
}
function coin(x, y, d) { W.coins.push({ x, y: y + .75, z: -d, got: 0 }); }
function buildCoins() {
  const n = Math.max(W.coins.length, 1), leaf = new THREE.ConeGeometry(.13, .34, 6), body = new THREE.ConeGeometry(.19, .62, 14);
  leaf.rotateX(Math.PI); leaf.translate(0, .4, 0); body.rotateX(Math.PI); body.translate(0, -.03, 0);
  W.ci = [new THREE.InstancedMesh(body, mat('#ff7a1c', { emissive: '#5a1c00' }), n), new THREE.InstancedMesh(leaf, mat('#3fc04c', { emissive: '#0c3a10' }), n)];
  W.ci.forEach(m => { m.frustumCulled = false; scene.add(m); });
}
function plant(list, T) {
  const snow = T.plant === 'snow', n = list.length * 26; if (!n) return;
  const geo = snow ? new THREE.SphereGeometry(.2, 8, 6) : new THREE.ConeGeometry(.09, .34, 5); geo.translate(0, snow ? 0 : .16, 0);
  const m = new THREE.InstancedMesh(geo, mat('#ffffff'), n), o = new THREE.Object3D(), c = new THREE.Color(); let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  const cols = snow ? ['#ffffff', '#eaf4ff'] : ['#3f9f35', '#4bb03d', '#3f9f35', '#ffffff', '#ffd93b', '#ff8fb0'];
  list.forEach((s, a) => { for (let k = 0; k < 26; k++) { const edge = rnd() < .5, x = edge ? (rnd() < .5 ? -1 : 1) * (s.w / 2 - .35 - rnd() * .6) : (rnd() - .5) * (s.w - .8), z = edge ? (rnd() - .5) * (s.l - .8) : (rnd() < .5 ? -1 : 1) * (s.l / 2 - .35 - rnd() * .6); o.position.set(s.x + x, s.top, s.z + z); o.scale.setScalar(.7 + rnd() * .8); o.updateMatrix(); m.setMatrixAt(a * 26 + k, o.matrix); m.setColorAt(a * 26 + k, c.set(cols[rnd() * cols.length | 0])); } });
  m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
}
function goal(x, y, d) {
  const g = group(scene, x, y, -d), pole = '#fff6df';
  part(g, G.cyl, '#ffc928', 0, .1, 0, 1.9, .2, 1.9); for (const k of [-1, 1]) { part(g, G.cyl, pole, k * 1.5, 1.8, 0, .16, 3.4, .16); part(g, G.ball, '#ff5a36', k * 1.5, 3.6, 0, .3); }
  part(g, G.box, pole, 0, 3.4, 0, 3.2, .24, .26); const bell = group(g, 0, 3.3, 0), gold = mat('#ffc61a', { emissive: '#7a4a00' });
  part(bell, G.ball, gold, 0, -.5, 0, .55, .5, .55); part(bell, G.cyl, gold, 0, -.75, 0, .58, .4, .58); part(bell, G.torus, gold, 0, -.95, 0, .6, .6, .4).rotation.x = Math.PI / 2; part(bell, G.ball, '#8a5200', 0, -1.1, 0, .17);
  W.goal = { pos: new V3(x, y, -d), bell, k: 0 };
}
function foe(kind, x, y, d, near) {
  const m = kind === 'jelly' ? makeJelly(['#ef5fa7', '#8a6bf0', '#38b6e8'][W.foes.length % 3]) : makeSpiky(); m.root.position.set(x, y, -d); scene.add(m.root);
  const s = W.solids.find(s => !s.hidden && !s.crate && Math.abs(s.top - y) < .1 && inside(s, x, -d, 0));
  W.foes.push({ kind, m, pos: m.root.position, s, home: new V3(x, y, -d), a: x + d, t: x * 1.7 + d, chase: !!near, r: kind === 'jelly' ? .5 : .52, h: .9 });
}
function scenery(T, i) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, t: { value: 0 }, n: { value: i === 1 ? 1 : 0 } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b;uniform float t,n;varying vec3 p;void main(){vec3 c=mix(b,a,smoothstep(-.08,.5,p.y));
      if(n>.5){float x=atan(p.x,-p.z);float w=.24+.07*sin(x*3.+t*.2)+.03*sin(x*9.-t*.35);float g=exp(-pow((p.y-w)*11.,2.))*(.55+.45*sin(x*34.+t));float g2=exp(-pow((p.y-w-.16)*9.,2.))*(.5+.5*sin(x*21.-t*.7));c+=vec3(.1,.85,.55)*g*.6+vec3(.55,.25,.9)*g2*.4;
      vec3 q=floor(p*90.);float h=fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);c+=step(.9965,h)*smoothstep(.1,.4,p.y);}
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` })); scene.add(sky);
  const lava = T.floor === 'lava', tex = canvasTex(256, (g, s) => {
    g.fillStyle = lava ? '#ff6a13' : T.floor === 'sea' ? '#1fa3dd' : '#8fa6ee'; g.fillRect(0, 0, s, s);
    for (let k = 0; k < 46; k++) { const x = Math.random() * s, y = Math.random() * s, r = 6 + Math.random() * 20; g.strokeStyle = g.fillStyle = lava ? (k % 3 ? '#ffb224' : '#d93a08') : T.floor === 'sea' ? (k % 3 ? '#48bdeb' : '#8fdcf6') : '#a9bcf6'; g.lineWidth = 3; for (const a of [-s, 0, s]) for (const b of [-s, 0, s]) { g.beginPath(); g.ellipse(x + a, y + b, r * 1.6, r * .6, 0, 0, TAU); lava && k % 2 ? g.fill() : g.stroke(); } }
  }, 46); W.tex.push(tex);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), new THREE.MeshBasicMaterial({ map: tex })); floor.rotation.x = -Math.PI / 2; floor.position.y = T.floorY; scene.add(floor);
  // 雲と遠くの山
  const puffs = [], far = new THREE.Group(); scene.add(far); const cm = mat(['#ffffff', '#8fa2ea', '#6b2a30'][i], { emissive: ['#9fb8c8', '#26357c', '#2a0a10'][i] });
  for (let k = 0; k < 16; k++) { const g = group(far, (k % 2 ? 1 : -1) * (24 + k * 37 % 40), 1 + k * 23 % 16, 20 - k * 13); for (let q = 0; q < 4; q++) part(g, G.ball, cm, (q - 1.5) * 2.6, Math.sin(q * 2) * .5, 0, 2.6 - Math.abs(q - 1.5) * .6, 1.7 - Math.abs(q - 1.5) * .35, 1.8); g.traverse(o => { o.castShadow = o.receiveShadow = false; }); puffs.push(g); }
  for (let k = 0; k < 16; k++) { const s = 9 + k * 7 % 12, g = group(far, (k % 2 ? 1 : -1) * (42 + k * 11 % 34), T.floorY, 10 - k * 13); part(g, i ? G.spike : G.ball, ['#58b86a', '#8b9fe4', '#4a1f2e'][i], 0, i ? s * .7 : 0, 0, s, i ? s * 1.5 : s * .9, s); if (i === 1) part(g, G.spike, '#f2f8ff', 0, s * 1.17, 0, s * .39, s * .59, s * .39); if (i === 2) part(g, G.spike, mat('#ff7a1c', { emissive: '#ff4a00' }), 0, s * 1.32, 0, s * .13, s * .3, s * .13); g.traverse(o => { o.castShadow = o.receiveShadow = false; }); }
  let flakes; if (i) { const n = 320, a = new Float32Array(n * 3); for (let k = 0; k < n * 3; k++) a[k] = Math.random() * 40; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); flakes = new THREE.Points(g, new THREE.PointsMaterial({ color: i === 1 ? '#ffffff' : '#ffb347', size: i === 1 ? .16 : .12 })); flakes.frustumCulled = false; scene.add(flakes); }
  W.ticks.push((t, dt) => {
    sky.position.copy(cam.position); sky.material.uniforms.t.value = t; floor.position.x = P.pos.x; floor.position.z = P.pos.z; tex.offset.set(P.pos.x / 640 * 46 + t * .12, -P.pos.z / 640 * 46 + t * .05);
    puffs.forEach((g, k) => { g.position.x += dt * .3; if (g.position.x > 75) g.position.x = -75; });
    if (flakes) { const a = flakes.geometry.attributes.position.array, v = i === 1 ? -1.6 : 1.1; for (let k = 0; k < a.length; k += 3) { a[k + 1] = (a[k + 1] + v * dt + 40) % 40; a[k] = (a[k] + Math.sin(t + k) * dt * .4 + 40) % 40; } flakes.geometry.attributes.position.needsUpdate = true; flakes.position.set(P.pos.x - 20, P.pos.y - 14, P.pos.z - 26); }
  });
}
// 星くずや土けむり
const Fx = {
  init() { this.list = []; this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), 260); this.m.frustumCulled = false; this.m.count = 0; this.m.setColorAt(0, new THREE.Color('#fff')); scene.add(this.m); this.o = new THREE.Object3D(); this.c = new THREE.Color(); },
  burst(p, n, cols, sp = 5, up = 4, size = .16, g = 12) { for (let i = 0; i < n && this.list.length < 260; i++) { const a = Math.random() * TAU, s = sp * (.4 + Math.random() * .6); this.list.push({ p: p.clone(), v: new V3(Math.cos(a) * s, up * (.3 + Math.random()), Math.sin(a) * s), t: 0, l: .4 + Math.random() * .5, s: size * (.6 + Math.random() * .8), c: cols[i % cols.length], g }); } },
  dust(n = 6) { this.burst(P.pos, n, ['#ffffff', '#f0e6d6'], 2.4, .9, .15, 0); },
  step(dt) {
    this.list = this.list.filter(q => (q.t += dt) < q.l);
    this.list.forEach((q, i) => { q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); this.o.position.copy(q.p); this.o.scale.setScalar(q.s * (1 - q.t / q.l)); this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix); this.m.setColorAt(i, this.c.set(q.c)); });
    this.m.count = this.list.length; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true;
  }
};

// ================= 当たり判定 =================
function inside(s, x, z, pad) {
  if (s.r) return Math.hypot(x - s.x, z - s.z) < s.r + pad;
  const dx = Math.max(Math.abs(x - s.x) - s.w / 2, 0), dz = Math.max(Math.abs(z - s.z) - s.l / 2, 0); return dx * dx + dz * dz < pad * pad || (!dx && !dz);
}
function pushOut(s, p) {
  if (s.r) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || .001, m = s.r + R; if (d < m) { p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; return [dx / d, dz / d]; } return; }
  const cx = clamp(p.x, s.x - s.w / 2, s.x + s.w / 2), cz = clamp(p.z, s.z - s.l / 2, s.z + s.l / 2), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
  if (d >= R) return;
  if (d > 1e-5) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; return [dx / d, dz / d]; }
  const ox = s.w / 2 - Math.abs(p.x - s.x), oz = s.l / 2 - Math.abs(p.z - s.z), sx = Math.sign(p.x - s.x) || 1, sz = Math.sign(p.z - s.z) || 1;
  if (ox < oz) { p.x = s.x + sx * (s.w / 2 + R); return [sx, 0]; } p.z = s.z + sz * (s.l / 2 + R); return [0, sz];
}
function moveWorld(dt) {
  W.t += dt;
  for (const s of W.solids) {
    if (s.gone) continue; const x = s.x, y = s.top, z = s.z;
    if (s.move) s.move(W.t);
    if (s.fall) {
      const f = s.fall;
      if (P.ground === s && !f.t) { f.t = .001; }
      if (f.t) { f.t += dt; if (f.t > .55) s.top -= Math.min((f.t - .55) * 22, 16) * dt; s.g.rotation.z = f.t < .55 ? Math.sin(f.t * 60) * .03 : 0; if (f.t > 3.4) { s.top = f.y; f.t = 0; s.dy = 0; s.g.position.y = s.top; s.g.scale.setScalar(.01); continue; } }
      if (s.g.scale.x < 1) s.g.scale.setScalar(Math.min(1, s.g.scale.x + dt * 5));
    }
    s.dx = s.x - x; s.dy = s.top - y; s.dz = s.z - z;
    if (s.g) { if (!s.press) s.g.position.x = s.x; s.g.position.y = s.top; s.g.position.z = s.z; }
  }
}
function breakCrate(s) {
  if (s.gone) return; s.gone = true; s.g.visible = false; const p = new V3(s.x, s.top - .6, s.z);
  Fx.burst(p, 16, s.gift ? ['#ff6f91', '#fff6df'] : ['#ffb02e', '#fff6df', '#c9701a'], 5, 5, .2); Sound.play('crate'); shake = Math.max(shake, .1); Input.rumble(80, .4);
  if (s.gift && P.hp < 3) { P.hp++; Sound.play('heart'); pop('ハート回復！'); Fx.burst(p, 10, ['#ff4f6d'], 3, 5); } else { getCoin(s.gift ? 5 : 3); }
  hud();
}
function getCoin(n) { GAME.coins += n; Sound.play('carrot'); while (GAME.coins >= 50) { GAME.coins -= 50; GAME.lives++; Sound.play('heart'); pop('残りが1ふえた！'); } hud(); }
function killFoe(f, dir) { f.dead = .001; f.fly = dir; GAME.kills = (GAME.kills || 0) + 1; Fx.burst(f.pos.clone().add(new V3(0, .5, 0)), 14, f.kind === 'jelly' ? ['#ff9fd0', '#ffffff'] : ['#ffd34a', '#ffffff'], 4, 5, .17); getCoin(1); }

// ================= プレイヤー =================
function place(v, yaw = Math.PI) { P.pos.copy(v); P.vel.set(0, 0, 0); P.yaw = yaw; Object.assign(P, { ground: null, coy: 0, buf: 0, hover: .75, spin: 0, pound: 0, sq: 0, inv: 0, run: 0, chain: 0, out: 0, safe: 0 }); hero.root.visible = true; }
function hurt(fx, fz, force) {
  if (P.inv > 0 && !force || GAME.god || P.out || GAME.mode !== 'play') return; P.hp--; P.inv = 1.8; hud(); Sound.play('hurt'); shake = .3; Input.rumble(220, .8); freeze = .06;
  const l = Math.hypot(fx, fz) || 1; P.vel.set(fx / l * 7, 6.5, fz / l * 7); P.ground = null; P.pound = 0; P.stun = .28;
  if (P.hp <= 0) lose();
}
function lose() {
  if (P.out) return; P.out = 1; GAME.lives--; hud(); Sound.play('lost'); Sound.start(null); Input.rumble(400, 1);
  setTimeout(() => wipe(() => {
    if (GAME.lives <= 0) { GAME.lives = 5; GAME.coins = 0; GAME.medals.clear(); title(); say('ざんねん！ またさいしょから挑戦しよう'); return; }
    P.hp = 3; build(GAME.lv); restoreCp(); Sound.start(LEVELS[GAME.lv]); hud();
  }), 900);
}
function restoreCp() { const c = W.checks[GAME.cp]; W.checks.forEach((k, i) => { if (i <= GAME.cp) lit(k); }); place(c ? c.pos.clone().add(new V3(0, .1, .9)) : W.spawn); camYaw = 0; snapCam(); }
function lit(c) { c.on = true; c.fl.material.color.set('#ff5a36'); }
function fell() {
  if (P.out) return;
  Fx.burst(new V3(P.pos.x, W.floorY + .2, P.pos.z), 24, GAME.lv === 2 ? ['#ff9a1c', '#ffdc5a'] : ['#ffffff', '#8fdcf6'], 4, 8, .28);
  if (GAME.god) { place(W.spawn); return; }
  P.hp--; hud(); if (P.hp <= 0) return lose();
  P.out = 1; Sound.play('hurt'); Input.rumble(250, .7); setTimeout(() => wipe(() => { restoreCp(); if (W.boss && W.boss.st !== 'dead') resetBoss(); W.solids.forEach(s => { if (s.fall) { s.top = s.fall.y; s.fall.t = 0; } }); P.inv = 1.2; }), 350);
}
function step(dt) {
  moveWorld(dt); const I = Input, p = P.pos, v = P.vel;
  if (P.out) { if (P.hp <= 0) { v.y -= 26 * dt; p.y += Math.max(v.y, -12) * dt * .4; hero.root.rotation.y += dt * 9; } foes(dt); return; }
  // 移動
  const s = Math.sin(camYaw), c = Math.cos(camYaw), stun = (P.stun = Math.max(0, (P.stun || 0) - dt)) > 0;
  let ix = I.x * c + I.y * s, iz = -I.x * s + I.y * c; if (stun || P.pound) ix = iz = 0;
  const mag = Math.min(1, Math.hypot(ix, iz)), top = I.dash ? DASH : WALK, ice = P.ground && P.ground.ice;
  const acc = P.ground ? (ice ? (mag ? 13 : 4) : (mag ? 48 : 40)) : (mag ? 30 : 6);
  const tx = ix * top, tz = iz * top, ex = tx - v.x, ez = tz - v.z, el = Math.hypot(ex, ez), k = el ? Math.min(1, acc * dt / el) : 0;
  if (!stun) { v.x += ex * k; v.z += ez * k; }
  if (mag > .05) P.yaw += angDiff(Math.atan2(ix, iz), P.yaw) * (1 - Math.exp(-(P.ground ? 16 : 9) * dt));
  // ジャンプと耳ふわり
  P.coy = P.ground ? .11 : P.coy - dt; P.buf = I.hit.jump ? .13 : P.buf - dt; if (P.ground) { P.hover = .75; }
  P.hov = false;
  if (P.buf > 0 && P.coy > 0 && !P.pound && !stun) { v.y = JUMP + (Math.hypot(v.x, v.z) > 7 ? .9 : 0); if (P.ground) { v.x += P.ground.dx / dt * .5; v.z += P.ground.dz / dt * .5; } P.ground = null; P.coy = P.buf = 0; P.sq = .3; P.rise = true; Sound.play('jump'); Fx.dust(5); }
  if (I.hit.act && !stun) {
    if (P.ground || P.coy > 0) { if (P.spin <= 0) { P.spin = .42; Sound.play('spin'); } }
    else if (!P.pound) { P.pound = .001; v.set(0, 2.5, 0); Sound.play('spin'); }
  }
  P.spin = Math.max(0, P.spin - dt);
  if (P.pound) { P.pound += dt; if (P.pound > .22) v.y = -26; else v.y = 1; }
  else {
    const g = v.y > 0 ? (I.jump || !P.rise ? 25 : 52) : 32; v.y = Math.max(v.y - g * dt, -20);
    if (I.jump && v.y < -1.3 && P.hover > 0 && !P.ground && !stun) { v.y = -1.3; P.hover -= dt; P.hov = true; }
  }
  // 足場といっしょに動く
  const gr = P.ground; if (gr) { p.x += gr.dx; p.y += gr.dy; p.z += gr.dz; }
  p.x += v.x * dt; p.z += v.z * dt;
  for (const q of W.solids) {
    if (q.gone || p.y > q.top - .35 || p.y + H < q.top - q.h + .2 || !inside(q, p.x, p.z, R)) continue;
    const n = pushOut(q, p); if (n) { const d = v.x * n[0] + v.z * n[1]; if (d < 0) { v.x -= n[0] * d; v.z -= n[1] * d; } }
  }
  p.y += v.y * dt; let land = null;
  for (const q of W.solids) {
    if (q.gone || !inside(q, p.x, p.z, R - .02)) continue; const bot = q.top - q.h;
    if (p.y <= q.top + .001 && p.y > q.top - .4 && v.y <= Math.max(0, q.dy / dt) + .01) { if (!land || q.top > land.top) land = q; }
    else if (p.y + H > bot && p.y + H < bot + .4 && p.y < bot) {
      if (q.press && q.dy < 0 && P.ground) { hurt(Math.random() - .5, 1); }
      else if (v.y > 0) { p.y = bot - H; v.y = -1; if (q.crate) breakCrate(q); }
    }
  }
  if (land) {
    const was = P.ground, vy = v.y; p.y = land.top; v.y = Math.min(0, land.dy / dt);
    if (!was) {
      P.chain = 0; P.rise = false;
      if (P.pound) { P.pound = 0; P.stun = .12; P.sq = -.45; shake = .22; Sound.play('pound'); Input.rumble(130, .7); Fx.dust(16); if (land.crate) { breakCrate(land); v.y = 7; } foesNear(2, true); }
      else if (vy < -5) { P.sq = -.28; Fx.dust(5); }
    }
    P.ground = land;
  } else P.ground = null;
  if (P.spin > .1) { for (const q of W.solids) if (q.crate && !q.gone && Math.abs(q.top - .6 - p.y - .6) < 1.1 && inside(q, p.x, p.z, 1)) breakCrate(q); foesNear(1.35); }
  P.inv = Math.max(0, P.inv - dt);
  if (p.y < W.floorY + .3) return fell();
  foes(dt); if (P.out) return; things(dt);
}
function foesNear(r, all) { for (const f of W.foes) if (!f.dead && Math.abs(f.pos.y - P.pos.y) < 1.3 && Math.hypot(f.pos.x - P.pos.x, f.pos.z - P.pos.z) < r + f.r) { killFoe(f, new V3(f.pos.x - P.pos.x, 0, f.pos.z - P.pos.z).normalize()); Sound.play('stomp'); } }
function bounce(v) { P.vel.y = Input.jump ? v + 2.5 : v; P.ground = null; P.pound = 0; P.hover = .75; P.rise = false; P.sq = .3; }
function foes(dt) {
  const p = P.pos;
  for (const f of W.foes) {
    if (f.dead) { f.dead += dt; if (f.fly) { f.pos.addScaledVector(f.fly, dt * 11); f.pos.y += (6 - f.dead * 24) * dt; f.m.root.rotation.x += dt * 12; } else f.m.root.scale.set(1.3, .15, 1.3); if (f.dead > (f.fly ? .8 : .35)) f.m.root.visible = false; continue; }
    f.t += dt; const dx = p.x - f.pos.x, dz = p.z - f.pos.z, d = Math.hypot(dx, dz), near = d < 6 && Math.abs(p.y - f.pos.y) < 2.5 && !P.out;
    let sp; if (f.kind === 'jelly') { const hop = Math.abs(Math.sin(f.t * 4)); sp = near ? 2.7 * hop : 1.3 * hop; f.a += angDiff(near ? Math.atan2(dx, dz) : f.a + Math.sin(f.t * .7) * .9, f.a) * dt * 4; f.m.g.position.y = hop * .28; f.m.g.scale.set(1.08 - hop * .16, .9 + hop * .2, 1.08 - hop * .16); }
    else { sp = 1.7; f.a += Math.sin(f.t * .6) * dt * 1.4; f.m.g.rotation.z = Math.sin(f.t * 6) * .12; }
    let nx = f.pos.x + Math.sin(f.a) * sp * dt, nz = f.pos.z + Math.cos(f.a) * sp * dt;
    if (f.s && f.s.r ? Math.hypot(nx - f.s.x, nz - f.s.z) > f.s.r - .7 : f.s && (Math.abs(nx - f.s.x) > f.s.w / 2 - .7 || Math.abs(nz - f.s.z) > f.s.l / 2 - .7)) { if (!near || f.kind !== 'jelly') f.a = Math.atan2(f.home.x - f.pos.x, f.home.z - f.pos.z); nx = f.pos.x; nz = f.pos.z; if (f.s.r ? Math.hypot(nx - f.s.x, nz - f.s.z) > f.s.r - .6 : 0) { nx += (f.home.x - nx) * dt; nz += (f.home.z - nz) * dt; } }
    f.pos.x = nx; f.pos.z = nz; if (f.s) f.pos.y = f.s.top; f.m.root.rotation.y += angDiff(near && f.kind === 'jelly' ? Math.atan2(dx, dz) : f.a, f.m.root.rotation.y) * dt * 6;
    if (P.out || d > f.r + R || p.y > f.pos.y + f.h || p.y + H < f.pos.y) continue;
    if (P.spin > .1) { killFoe(f, new V3(-dx, 0, -dz).normalize()); Sound.play('stomp'); }
    else if (P.vel.y < 1 && p.y > f.pos.y + .35 && !P.ground && f.kind === 'jelly') { killFoe(f); Sound.play('stomp', P.chain++); Input.rumble(70, .4); bounce(9); freeze = .04; }
    else hurt(dx, dz);
  }
  bossStep(dt);
}
function things(dt) {
  const p = P.pos, cy = p.y + .6;
  for (const c of W.coins) if (!c.got && Math.hypot(c.x - p.x, c.z - p.z) < .85 && Math.abs(c.y - cy) < 1) { c.got = 1; getCoin(1); Fx.burst(new V3(c.x, c.y, c.z), 5, ['#ffd27a', '#fff'], 2, 3, .1); }
  for (const m of W.medals) if (!m.got && Math.hypot(m.g.position.x - p.x, m.g.position.z - p.z) < 1.15 && Math.abs(m.y - cy) < 1.5) { m.got = true; m.g.visible = false; GAME.medals.add(m.id); Sound.play('medal'); Input.rumble(180, .5); Fx.burst(m.g.position, 26, ['#ffd84a', '#fff6c0', '#ff9f1c'], 5, 6, .2); pop('金のにんじんを見つけた！'); hud(); }
  W.checks.forEach((c, i) => { if (!c.on && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 2.6 && Math.abs(c.pos.y - p.y) < 2.5) { lit(c); GAME.cp = Math.max(GAME.cp, i); Sound.play('check'); Fx.burst(c.pos.clone().add(new V3(0, 2, 0)), 16, ['#ff5a36', '#ffc928'], 3, 5); pop('ここから再開できるよ'); } });
  for (const b of W.pads) { b.k = Math.max(0, b.k - dt * 3); if (Math.hypot(b.pos.x - p.x, b.pos.z - p.z) < 1.2 && p.y < b.pos.y + .75 && p.y > b.pos.y - .3 && P.vel.y <= .5) { P.vel.y = 17.2; P.ground = null; P.pound = 0; P.coy = 0; P.rise = false; P.hover = .75; P.sq = .5; b.k = 1; Sound.play('pad'); Input.rumble(100, .5); } }
  for (const b of W.bars) { const dx = p.x - b.x, dz = p.z - b.z; for (let q = 0; q < b.n; q++) { const a = b.a + q * Math.PI, sx = Math.sin(a), sz = Math.cos(a), u = clamp(dx * sx + dz * sz, 0, b.len); if (Math.hypot(dx - sx * u, dz - sz * u) < .2 + R - .08 && p.y < b.y + .66 && p.y > b.y - .8) hurt(dx - sx * u, dz - sz * u); } }
  for (const r of W.rollers) if (r.live && Math.hypot(r.g.position.x - p.x, r.g.position.z - p.z) < 1.05 && p.y < r.y + 1.45 && p.y > r.y - 1) hurt(p.x - r.x, 1.2);
  for (const w of W.waves) if (!w.hit && Math.abs(Math.hypot(p.x - w.x, p.z - w.z) - w.r) < .45 && p.y < w.y + .55 && p.y > w.y - .5) { w.hit = 1; hurt(p.x - w.x, p.z - w.z); }
  const g = W.goal; if (g && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < 1.7 && Math.abs(g.pos.y - p.y) < 3) clear();
}
// ================= ボス =================
function resetBoss() { const b = W.boss; Object.assign(b, { hp: 3, st: 'sleep', t: 0, inv: 0, s: 4.2, vy: 0 }); b.pos.copy(b.home); W.waves.forEach(w => scene.remove(w.m)); W.waves = []; $('boss').hidden = true; W.foes.forEach(f => { if (f.chase && !f.dead) { f.dead = 9; f.m.root.visible = false; } }); }
function bossStep(dt) {
  for (const w of W.waves) { w.r += dt * 8.5; w.m.scale.set(w.r, w.r, 1.6); w.m.material.opacity = clamp((13 - w.r) / 3, 0, .9); if (w.r > 12.6) scene.remove(w.m); } W.waves = W.waves.filter(w => w.r <= 12.6);
  const b = W.boss; if (!b || b.st === 'gone') return; const p = P.pos, dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz), rage = 1 + (3 - b.hp) * .28;
  b.t += dt; b.inv = Math.max(0, b.inv - dt); let sx = 1, sy = 1;
  if (b.st === 'sleep') { sy = .92 + Math.sin(b.t * 2) * .05; if (Math.hypot(p.x - b.home.x, p.z - b.home.z) < 11 && Math.abs(p.y - b.y) < 3) { b.st = 'wait'; b.t = -.6; bossHud(); Sound.play('boss'); pop('キングプルンがあらわれた！'); shake = .4; } }
  else if (b.st === 'wait') { const c = clamp((b.t * rage - .7) / .5, 0, 1); sy = 1 - c * .32 + Math.sin(b.t * 8) * .03; sx = 1 + c * .16; if (b.t * rage > 1.2) { b.st = 'jump'; b.t = 0; const m = Math.min(d, 8), T = 1.05 / rage ** .5; b.vx = dx / (d || 1) * m / T; b.vz = dz / (d || 1) * m / T; b.T = T; Sound.play('jump'); } }
  else if (b.st === 'jump') {
    const u = b.t / b.T; b.pos.x += b.vx * dt; b.pos.z += b.vz * dt; const q = Math.hypot(b.pos.x - b.home.x, b.pos.z + -b.home.z), lim = 8.5; if (q > lim) { b.pos.x = b.home.x + (b.pos.x - b.home.x) * lim / q; b.pos.z = b.home.z + (b.pos.z - b.home.z) * lim / q; }
    b.pos.y = b.y + Math.max(0, 4 * u * (1 - u)) * 4.4; sy = 1.14; sx = .93;
    if (u >= 1) { b.pos.y = b.y; b.st = 'wait'; b.t = -.9; shake = .45; Sound.play('boss'); Input.rumble(220, .9); wave(b); if (b.hp === 1) setTimeout(() => { if (W.boss === b && b.st !== 'dead' && b.st !== 'sleep' && b.st !== 'gone') wave(b); }, 550); }
  } else if (b.st === 'dead') { const u = b.t; sx = 1 + Math.sin(u * 30) * .08; sy = Math.max(.05, 1 - u * .5); if (Math.random() < .3) Fx.burst(b.pos.clone().add(new V3(0, 1, 0)), 4, ['#e08cff', '#ffffff', '#ffc928'], 6, 7, .3); if (u > 1.9) { b.st = 'gone'; b.m.root.visible = false; Fx.burst(b.pos, 60, ['#e08cff', '#ffc928', '#fff'], 9, 10, .35); Sound.play('bell'); goal(b.home.x, b.y, -b.home.z); pop('やった！ 鐘を鳴らそう'); Sound.start(LEVELS[0]); } }
  const k = b.st === 'wait' && b.t < -.6 ? 1 + b.t : 0; if (k) { sy = .72; sx = 1.18; }
  b.m.g.scale.set(damp(b.m.g.scale.x, sx, 14, dt), damp(b.m.g.scale.y, sy, 14, dt), damp(b.m.g.scale.z, sx, 14, dt)); b.m.root.scale.setScalar(damp(b.m.root.scale.x, b.s, 6, dt)); b.m.root.visible = b.st !== 'gone' && !(b.inv > 0 && Math.sin(b.inv * 40) > .4);
  if (b.st !== 'dead' && b.st !== 'sleep') b.m.root.rotation.y += angDiff(Math.atan2(dx, dz), b.m.root.rotation.y) * dt * 5;
  if (P.out || b.st === 'dead' || b.st === 'gone') return; const r = b.s * .52, h = b.s * .8 * b.m.g.scale.y;
  if (d < r + R && p.y < b.pos.y + h && p.y + H > b.pos.y) {
    if (P.vel.y < 0 && p.y > b.pos.y + h * .55 && !P.ground) {
      p.y = b.pos.y + h; bounce(12); const l = d || 1; P.vel.x = dx / l * 6; P.vel.z = dz / l * 6; P.stun = .15;
      if (b.inv <= 0) { b.hp--; b.inv = 1.4; b.s -= .5; b.st = 'wait'; b.t = -.7; b.pos.y = b.y; freeze = .12; shake = .5; Input.rumble(260, 1); Sound.play('stomp', b.hp ? 0 : 3); Fx.burst(p, 26, ['#e08cff', '#fff'], 6, 6, .25); bossHud(); if (b.hp <= 0) { b.st = 'dead'; b.t = 0; b.inv = 0; Sound.start(null); W.foes.forEach(f => { if (f.chase && !f.dead) killFoe(f); }); $('boss').hidden = true; } else foe('jelly', b.home.x + (3 - b.hp) * 3 - 4, b.y, -b.home.z - 6, true); }
    } else if (b.inv <= 0) hurt(dx, dz);
    else { const l = d || 1; p.x = b.pos.x + dx / l * (r + R); p.z = b.pos.z + dz / l * (r + R); }
  }
}
function wave(b) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, .022, 8, 64), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true })); m.rotation.x = Math.PI / 2; m.position.set(b.pos.x, b.y + .22, b.pos.z); scene.add(m); W.waves.push({ x: b.pos.x, z: b.pos.z, y: b.y, r: b.s * .45, m }); }

// ================= 毎フレームの見た目 =================
const O = new THREE.Object3D();
function animate(dt) {
  clock += dt; const t = clock, h = hero, v = P.vel, sp = Math.hypot(v.x, v.z), g = P.ground, title = GAME.mode === 'title';
  h.root.position.copy(P.pos); if (!P.out || P.hp > 0) h.root.rotation.y = P.yaw; h.root.visible = !(P.inv > 0 && !P.out && Math.sin(P.inv * 38) > .3);
  P.run = (P.run || 0) + sp * dt * 2.1; const run = g ? clamp(sp / WALK, 0, 1.5) : 0, sw = Math.sin(P.run) * run;
  P.sq = damp(P.sq || 0, 0, 9, dt); h.g.scale.set(1 - P.sq * .5, 1 + P.sq, 1 - P.sq * .5);
  h.g.position.y = g ? Math.abs(Math.cos(P.run)) * .09 * run : 0; h.g.rotation.x = damp(h.g.rotation.x, P.pound > .22 ? 0 : g ? run * .16 : clamp(v.y * .012, -.15, .2), 10, dt);
  h.g.rotation.y = P.spin > 0 ? (1 - P.spin / .42) * TAU * 2 : P.pound && P.pound < .22 ? P.pound / .22 * TAU : 0;
  h.legs.forEach((l, i) => l.rotation.x = damp(l.rotation.x, P.pound ? -1.3 : g ? (i ? 1 : -1) * sw * 1.05 : (i ? .7 : -.5), 22, dt));
  h.arms.forEach((a, i) => { const k = i ? 1 : -1; a.rotation.x = damp(a.rotation.x, g ? -k * sw * 1.1 : 0, 20, dt); a.rotation.z = damp(a.rotation.z, k * (P.spin > 0 ? 1.55 : title || P.win ? 2.5 + Math.sin(t * 9) * .25 : g ? .45 : P.pound ? .3 : 1.7), 14, dt); });
  h.ears.forEach((e, i) => { const k = i ? 1 : -1, tx = P.hov ? .1 : clamp(-.12 - sp * .05 + (g ? Math.sin(P.run * 2) * .1 * run : v.y * -.045), -1.15, .5); e.rotation.x = damp(e.rotation.x, tx + Math.sin(t * 1.7 + i) * .04, 12, dt); e.rotation.z = damp(e.rotation.z, P.hov ? -k * (1 + Math.sin(t * 42) * .55) : -k * .16, P.hov ? 60 : 12, dt); });
  h.tail.rotation.x = .3 - Math.min(sp * .06, .5) + Math.sin(t * 7) * .08; h.body.position.y = .5 + (sp < .2 && g ? Math.sin(t * 2.6) * .012 : 0); h.head.position.y = 1 + (sp < .2 && g ? Math.sin(t * 2.6) * .02 : 0);
  if (g && sp > 7.6 && !g.ice && Math.random() < dt * 18) Fx.dust(1);
  // 足もとの影：どこに着地するかの目印
  let y = -99; for (const s of W.solids) if (!s.gone && s.top <= P.pos.y + .3 && s.top > y && inside(s, P.pos.x, P.pos.z, .05)) y = s.top; blob.visible = y > -90 && h.root.visible; blob.position.set(P.pos.x, y + .035, P.pos.z); blob.scale.setScalar(clamp(1 - (P.pos.y - y) * .05, .5, 1));
  W.coins.forEach((c, i) => { if (c.got) O.scale.setScalar(0); else { O.scale.setScalar(1); O.position.set(c.x, c.y + Math.sin(t * 3 + c.z) * .07, c.z); O.rotation.set(.3, t * 2.4 + c.z * .4, .2); } O.updateMatrix(); W.ci[0].setMatrixAt(i, O.matrix); W.ci[1].setMatrixAt(i, O.matrix); }); W.ci.forEach(m => { if (!W.coins.length) m.count = 0; m.instanceMatrix.needsUpdate = true; });
  W.medals.forEach(m => { m.g.rotation.y = t * 1.8; m.g.position.y = m.y + Math.sin(t * 2) * .12; }); W.checks.forEach(c => { c.f.rotation.y = damp(c.f.rotation.y, c.on ? Math.sin(t * 2.5) * .25 : 1.3, 6, dt); c.f.position.y = damp(c.f.position.y, c.on ? 1.95 : .75, 5, dt); });
  W.pads.forEach(b => b.c.scale.y = .36 * (1 - Math.sin(b.k * Math.PI * 3) * b.k * .6)); W.bars.forEach(b => b.arm.rotation.y = b.a);
  if (W.goal) W.goal.bell.rotation.x = Math.sin(t * (P.win ? 11 : 2)) * (P.win ? .6 : .1);
  W.ticks.forEach(f => f(t, dt)); Fx.step(dt); if (P.win && Math.random() < dt * 7) Fx.burst(P.pos.clone().add(new V3((Math.random() - .5) * 9, 4 + Math.random() * 3, (Math.random() - .5) * 5)), 18, [['#ff5a36', '#ffd84a'], ['#37c8f0', '#fff'], ['#ff8fc8', '#fff']][Math.random() * 3 | 0], 4, 3, .17, 5);
  camera(dt);
}
function hazards(dt) {
  for (const b of W.bars) b.a = (b.a + b.sp * dt) % TAU;
  for (const r of W.rollers) { const u = (W.t + r.ph) % 3.6, z = r.z1 + u * 6.4; r.live = z < r.z2 + 1; r.g.visible = z < r.z2 + 5; r.g.position.z = z; r.g.position.y = r.y + .85 - (z > r.z2 ? (z - r.z2) ** 2 * .35 : 0) + (u < .3 ? (0.3 - u) * 6 : 0); r.m.rotation.x += dt * 7.5; r.g.scale.setScalar(Math.min(1, u * 4 + .05)); }
}
function camGoal() {
  const tall = clamp(1.25 / cam.aspect, 1, 1.75), boss = W.boss && W.boss.st !== 'sleep' && W.boss.st !== 'gone' && W.boss.st !== 'dead';
  if (GAME.mode === 'title') { const a = calm ? .35 : .35 + Math.sin(clock * .25) * .28, wide = cam.aspect > 1.1; return [new V3(P.pos.x + Math.sin(a) * 5.4 * tall, 1.75, P.pos.z + Math.cos(a) * 5.4 * tall), new V3(P.pos.x - (wide ? 1.35 : 0), wide ? 1.05 : 1.45, P.pos.z)]; }
  if (P.win) return [new V3(P.pos.x + 1.5, W.goal.pos.y + 2.4, P.pos.z + 6.4 * tall), cam.aspect > 1.1 ? new V3(P.pos.x + 1.9, W.goal.pos.y + 1.5, P.pos.z) : new V3(P.pos.x, W.goal.pos.y - .6, P.pos.z)];
  const D = (boss ? 13.5 : 9.6) * tall, U = (boss ? 8 : 5.9) * tall, y = P.camY, s = Math.sin(camYaw), c = Math.cos(camYaw);
  return [new V3(P.pos.x + s * D, y + U, P.pos.z + c * D), new V3(P.pos.x - s * 2.6, y + .9, P.pos.z - c * 2.6)];
}
function snapCam() { P.camY = P.pos.y; const [a, b] = camGoal(); camPos.copy(a); camAt.copy(b); }
function camera(dt) {
  const py = P.pos.y, off = P.ground ? 0 : clamp(py - P.camY - 2.6, 0, 99) + Math.min(0, py - P.camY); P.camY = damp(P.camY ?? py, P.ground ? py : P.camY + off, P.ground ? 5 : 8, dt); if (P.out) P.camY = Math.max(P.camY, W.floorY + 1.5);
  const [a, b] = camGoal(), k = GAME.mode === 'play' && !P.win ? 9 : 4; camPos.lerp(a, 1 - Math.exp(-k * dt)); camAt.lerp(b, 1 - Math.exp(-k * dt));
  cam.position.copy(camPos); if (shake > 0 && !calm) { cam.position.x += (Math.random() - .5) * shake; cam.position.y += (Math.random() - .5) * shake; } shake = Math.max(0, shake - dt * 1.4); cam.lookAt(camAt);
  sun.target.position.set(P.pos.x, P.pos.y, P.pos.z - 5); sun.position.set(P.pos.x - 11, P.pos.y + 27, P.pos.z + 9);
}

// ================= 画面とメニュー =================
const SVG = {
  heart: on => `<svg viewBox="0 0 24 24" class="${on ? '' : 'off'}"><path d="M12 21C5 15.500 2 12 2 8a5.300 5.300 0 0 1 10-2.400A5.300 5.300 0 0 1 22 8c0 4-3 7.500-10 13z" fill="#ff4a5f"/></svg>`,
  carrot: on => `<svg viewBox="0 0 24 24" class="${on === 0 ? 'off' : ''}"><path d="M8 8c3-2 7 0 8 3-2 5-7 9-12 11C4 17 5 11 8 8z" fill="${on === undefined ? '#ff7a1c' : '#ffc61a'}"/><path d="M14 9c0-4 1-6 3-7 1 2 1 3 0 4 2-1 3-1 5 0-1 3-4 4-7 4z" fill="#46b84c"/></svg>`,
  face: () => `<svg viewBox="0 0 24 24"><ellipse cx="8.500" cy="6" rx="2.400" ry="5.500" fill="#fff4e6"/><ellipse cx="15.500" cy="6" rx="2.400" ry="5.500" fill="#fff4e6"/><ellipse cx="8.500" cy="6.500" rx="1" ry="3.500" fill="#ffb0a6"/><ellipse cx="15.500" cy="6.500" rx="1" ry="3.500" fill="#ffb0a6"/><circle cx="12" cy="15.500" r="7.500" fill="#fff4e6"/><circle cx="9" cy="15" r="1.300" fill="#20182b"/><circle cx="15" cy="15" r="1.300" fill="#20182b"/><circle cx="12" cy="17.500" r="1" fill="#ff7f8f"/></svg>`
};
const fmt = t => `${t / 60 | 0}:${(t % 60).toFixed(1).padStart(4, '0')}`;
function hud() {
  $('hp').innerHTML = [0, 1, 2].map(i => SVG.heart(i < P.hp)).join(''); $('hp').setAttribute('aria-label', `ハート ${P.hp}`);
  $('lives').innerHTML = SVG.face() + `<b>${GAME.lives}</b>`; $('coins').innerHTML = SVG.carrot() + `<b>${GAME.coins}</b>`; $('medals').innerHTML = [0, 1, 2].map(i => SVG.carrot(GAME.medals.has(i) ? 1 : 0)).join('');
}
function bossHud() { const b = W.boss; $('boss').hidden = false; $('boss').innerHTML = '<span>キングプルン</span>' + [0, 1, 2].map(i => `<i class="${i < b.hp ? 'on' : ''}"></i>`).join(''); }
let popT; function pop(s) { $('pop').textContent = s; $('pop').classList.add('on'); clearTimeout(popT); popT = setTimeout(() => $('pop').classList.remove('on'), 1900); }
const say = pop;
let wiping = false;
function wipe(f) { if (wiping) return; wiping = true; GAME.wiping = true; $('wipe').classList.add('on'); setTimeout(() => { f(); setTimeout(() => { $('wipe').classList.remove('on'); wiping = GAME.wiping = false; }, 120); }, 480); }
const kbd = k => [].concat(Input.label(k)).map(s => `<kbd>${s}</kbd>`).join('');
function prompts() {
  const key = Input.source === 'key', tch = Input.source === 'touch' || (coarse && !Input.pad);
  document.body.classList.toggle('touching', tch);
  const rows = tch ? [['スティック', '移動'], ['ジャンプ', 'おしっぱなしで耳ふわり'], ['ダッシュ', 'おしながら走る'], ['スピン', '空中ならヒップドロップ']].map(r => [`<kbd>${r[0]}</kbd>`, r[1]])
    : [[key ? '<kbd>WASD</kbd>' : '<kbd>左スティック</kbd>', '移動'], [kbd('jump'), 'ジャンプ。おしっぱなしで耳ふわり'], [kbd('dash'), 'おしながらダッシュ'], [kbd('act'), 'スピン。空中ならヒップドロップ'], [key ? '<kbd>Q</kbd><kbd>E</kbd>' : '<kbd>右スティック</kbd>', 'カメラを回す'], [kbd('start'), 'ポーズ']];
  document.querySelectorAll('.how').forEach(e => e.innerHTML = rows.map(r => `<li><span>${r[0]}</span>${r[1]}</li>`).join(''));
  $('padmsg').textContent = Input.blocked ? 'この画面ではコントローラーが使えないみたい。キーボードかタッチで遊べるよ' : Input.pad ? 'コントローラー接続中' : tch ? 'コントローラーをつなぐと、もっと遊びやすいよ' : 'コントローラーをつないで、どれかボタンをおしてね';
  $('padmsg').classList.toggle('ok', !!Input.pad);
}
const panels = ['title', 'pause', 'clear'];
function show(id, focus) { panels.forEach(p => $(p).hidden = p !== id); $('hud').hidden = !(id === null || id === 'pause'); $('touch').classList.toggle('live', id === null); if (id) ($(focus) || $(id).querySelector('button:not(:disabled)'))?.focus({ preventScroll: true }); else document.activeElement?.blur?.(); }
function cards() {
  $('cards').innerHTML = LEVELS.map((L, i) => { const lock = i >= save.open; return `<button id="c${i}" data-i="${i}" style="--c:${L.card}" ${lock ? 'disabled' : ''}><strong>${L.name}</strong><span class="m">${[0, 1, 2].map(k => SVG.carrot(save.medals[i].includes(k) ? 1 : 0)).join('')}</span><small>${lock ? 'まだ行けないよ' : save.best[i] ? 'ベスト ' + fmt(save.best[i]) : 'まだクリアしていない'}</small></button>`; }).join('');
}
function title() { GAME.mode = 'title'; GAME.lv = 0; GAME.cp = -1; P.win = false; build(0); P.hp = 3; place(new V3(0, 0, .5), .35); P.ground = W.solids[0]; W.foes.forEach(f => f.m.root.visible = false); cards(); $('boss').hidden = true; show('title', 'c' + Math.min(save.open - 1, 2)); snapCam(); Sound.start(LEVELS[0]); }
function start(i, resume) {
  GAME.mode = 'play'; GAME.lv = i; P.win = false; GAME.time = resume ? resume.time : 0; GAME.cp = resume ? resume.cp : -1; GAME.medals = new Set(resume ? resume.medals : []); if (resume) { GAME.coins = resume.coins; GAME.lives = resume.lives; } P.hp = resume ? resume.hp : 3;
  build(i); restoreCp(); $('boss').hidden = true; hud(); show(null); Sound.start(LEVELS[i]); $('course').innerHTML = `<b>コース${i + 1}</b>${LEVELS[i].name}<small>${LEVELS[i].note}</small>`; $('course').classList.remove('on'); void $('course').offsetWidth; $('course').classList.add('on');
}
function pause(on) { if (on && GAME.mode === 'play' && !P.win && !P.out && !wiping) { GAME.mode = 'pause'; show('pause'); Sound.start(null); } else if (!on && GAME.mode === 'pause') { GAME.mode = 'play'; Input.prev.jump = true; P.buf = 0; show(null); Sound.start(LEVELS[GAME.lv]); } }
function clear() {
  if (P.win) return; P.win = true; GAME.mode = 'won'; P.vel.set(0, 0, 0); P.yaw = 0; P.inv = 0; Sound.start(null); Sound.play('bell'); Sound.play('clear'); Input.rumble(500, .7);
  const i = GAME.lv, first = !save.best[i], rec = first || GAME.time < save.best[i]; if (rec) save.best[i] = GAME.time; save.medals[i] = [...new Set([...save.medals[i], ...GAME.medals])]; save.open = Math.max(save.open, Math.min(3, i + 2)); store();
  setTimeout(() => {
    const all = save.medals.flat().length; $('ct').textContent = i === 2 ? 'ぜんぶクリア！' : 'コースクリア！'; $('cs').innerHTML = `<span class="m">${[0, 1, 2].map(k => SVG.carrot(GAME.medals.has(k) ? 1 : 0)).join('')}</span><p>タイム <b>${fmt(GAME.time)}</b>${rec && !first ? '（新記録）' : ''}</p>${i === 2 ? `<p>キングプルンをたおして、島に平和がもどった。<br>${all === 9 ? '金のにんじんも9本コンプリート！' : `金のにんじんは ${all} / 9 本`}</p>` : ''}`;
    $('next').hidden = i === 2; show('clear', i === 2 ? 'again' : 'next');
  }, 2300);
}
GAME.padLost = () => { if (GAME.mode === 'play') { pause(true); pop('コントローラーが切れたよ'); } };
Object.assign(GAME, { start, title, step, hazards, place, build, save, camYaw: v => camYaw = v });

function menuNav() {
  const id = panels.find(p => !$(p).hidden); if (!id || wiping) return; const bs = [...$(id).querySelectorAll('button:not(:disabled):not([hidden])')], a = document.activeElement, i = bs.indexOf(a);
  if (Input.nav && Input.source !== 'touch') {
    if (i < 0) bs[0]?.focus(); else { // 押した方向にいちばん近いボタンへ
      const r = a.getBoundingClientRect(), D = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[Input.nav]; let best, bd = 1e9;
      for (const b of bs) { if (b === a) continue; const q = b.getBoundingClientRect(), x = q.left + q.width / 2 - r.left - r.width / 2, y = q.top + q.height / 2 - r.top - r.height / 2, al = x * D[0] + y * D[1], of = Math.abs(x * D[1]) + Math.abs(y * D[0]); if (al > 6 && al + of * 2 < bd) { bd = al + of * 2; best = b; } }
      if (best) { best.focus(); Sound.tone(700, .06, { type: 'square', vol: .06 }); }
    }
  }
  if (Input.hit.ok) { Sound.init(); (i < 0 ? bs[0] : a)?.click(); }
}
$('cards').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) { Sound.init(); Sound.play('check'); wipe(() => start(+b.dataset.i)); } });
$('resume').onclick = () => pause(false); $('retry').onclick = $('again').onclick = () => wipe(() => start(GAME.lv)); $('next').onclick = () => wipe(() => start(GAME.lv + 1));
$('quit').onclick = $('home').onclick = () => wipe(title); $('pbtn').onclick = () => pause(true);
document.querySelectorAll('.snd').forEach(b => b.onclick = () => { Sound.init(); const on = Sound.toggle(); document.querySelectorAll('.snd').forEach(q => { q.textContent = on ? '音：オン' : '音：オフ'; q.setAttribute('aria-pressed', on); }); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); Sound.ctx?.suspend(); } else Sound.ctx?.resume(); });

function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', resize);
let last = 0, acc = 0;
function sim(dt) { // 1/120秒きざみで進める
  acc = Math.min(acc + dt, .1);
  while (acc >= STEP) {
    acc -= STEP; if (freeze > 0) { freeze -= STEP; continue; }
    if (GAME.mode === 'play') { GAME.time += P.out ? 0 : STEP; hazards(STEP); step(STEP); Input.hit.jump = Input.hit.act = false; }
    else if (GAME.mode === 'title' || GAME.mode === 'won') { moveWorld(STEP); hazards(STEP); if (GAME.mode === 'won') { const y = W.goal.pos.y + .2; P.vel.y -= 25 * STEP; P.pos.y += P.vel.y * STEP; if (P.pos.y <= y) { P.pos.y = y; P.vel.y = 7; P.sq = -.2; } P.ground = null; } }
  }
}
GAME.sim = sim;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000 || 0, .1); last = now;
  Input.poll(dt); if (GAME.manual) return;
  if (Input.hit.start) { if (GAME.mode === 'play') pause(true); else if (GAME.mode === 'pause') pause(false); }
  if (GAME.mode === 'play') { camYaw += Input.camX; if (Input.hit.reset) camYaw = 0; } else menuNav();
  sim(dt); if (GAME.mode !== 'pause') animate(dt); $('time').textContent = fmt(GAME.time); renderer.render(scene, cam);
}
GAME.draw = () => { animate(1 / 30); renderer.render(scene, cam); };

Input.setup(prompts); resize(); prompts(); title();
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ play: GAME.mode === 'play' || GAME.mode === 'pause', lv: GAME.lv, cp: GAME.cp, time: GAME.time, medals: [...GAME.medals], coins: GAME.coins, lives: GAME.lives, hp: Math.max(1, P.hp) }));
hot?.ready?.(d => { if (d && d.play) { start(d.lv, d); pause(true); } });
requestAnimationFrame(frame);
