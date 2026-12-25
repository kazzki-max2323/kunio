// 風の島：地形・草木・空
'use strict';
const TAU = Math.PI * 2, SIZE = 320, CELLS = 256, CS = SIZE / CELLS;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
function rng(s) { return () => (s = s * 16807 % 2147483647) / 2147483647; }
const hash = (x, z) => { const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), u = ss(0, 1, x - i), v = ss(0, 1, z - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x, z) => noise(x, z) * .55 + noise(x * 2.1 + 5, z * 2.1) * .3 + noise(x * 4.3, z * 4.3 + 9) * .15;

// 場所。x=東, z=南。r までは高さ y の平地、e かけてまわりになじむ
const PLACE = {
  start: { x: 0, z: 98, r: 8, y: 5, e: 12 }, village: { x: 20, z: 58, r: 18, y: 5, e: 12 }, camp: { x: -80, z: 20, r: 13, y: 6, e: 11 },
  islet: { x: 70, z: 14, r: 5, y: 1.8, e: 9 }, tower: { x: 105, z: 14, r: 4.5, y: 17, e: 5 }, ruin: { x: 74, z: 76, r: 15, y: 5, e: 12 },
  peak: { x: -35, z: -72, r: 6, y: 51, e: 6 }, arena: { x: 58, z: -70, r: 20, y: 14, e: 9 }
};
const PATHS = [['start', 'village'], ['village', 'camp'], ['village', 'ruin'], ['village', [44, 34]], [[44, 34], [48, -20]], [[48, -20], 'arena'], [[-4, 42], [-22, -10]]];
const xy = q => Array.isArray(q) ? q : [PLACE[q].x, PLACE[q].z];
function shape(x, z) {
  const r = Math.hypot(x, z) + (fbm(x * .022 + 9, z * .022) - .5) * 34; let h = lerp(-7, 2.6 + fbm(x * .024, z * .024 + 3) * 8, ss(144, 116, r));
  const m = ss(54, 4, Math.hypot(x + 35, z + 72) + (fbm(x * .06, z * .06) - .5) * 15) * 46 / 9, q = Math.floor(m); h += 9 * (q + ss(.3, .85, m - q)) * ss(0, .35, m); // 段々の岩山
  h = lerp(-4, h, ss(18, 40, Math.hypot(x - 70, z - 14))); // 湖
  for (const k in PLACE) { const p = PLACE[k]; h = lerp(p.y, h, ss(p.r, p.r + p.e, Math.hypot(x - p.x, z - p.z))); }
  return h;
}
const HG = new Float32Array((CELLS + 1) ** 2);
for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) HG[j * (CELLS + 1) + i] = shape(i * CS - SIZE / 2, j * CS - SIZE / 2);
// 地面の高さ（画面に出ている三角形とぴったり同じ面）
function ground(x, z) {
  const u = clamp((x + SIZE / 2) / CS, 0, CELLS - .001), v = clamp((z + SIZE / 2) / CS, 0, CELLS - .001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, o = j * (CELLS + 1) + i, a = HG[o], d = HG[o + 1], b = HG[o + CELLS + 1], c = HG[o + CELLS + 2];
  return fx + fz < 1 ? a + (d - a) * fx + (b - a) * fz : c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}
function slope(x, z) { const e = .8, gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e), g = Math.hypot(gx, gz); return { gx, gz, g, ny: 1 / Math.sqrt(1 + g * g) }; }
// 崖や水の中を指定しても、いちばん近い平らな陸へずらす
function settle(x, z) { for (let r = 0; r < 26; r += .7) for (let a = 0; a < TAU; a += .5) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (ground(X, Z) > 1.3 && slope(X, Z).ny > .93) return [X, Z]; } return [x, z]; }
const desert = (x, z) => ss(46, 26, Math.hypot(x - 78, z - 80)), forest = (x, z) => ss(58, 26, Math.hypot(x + 78, z - 24)), near = (k, x, z) => Math.hypot(x - PLACE[k].x, z - PLACE[k].z);
function pathD(x, z) { let m = 99; for (const [a, b] of PATHS) { const [ax, az] = xy(a), [bx, bz] = xy(b), dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), w = Math.sin(t * 9) * 2.4 * Math.sin(t * Math.PI); const l = Math.hypot(dx, dz); m = Math.min(m, Math.hypot(x - ax - dx * t - dz / l * w, z - az - dz * t + dx / l * w)); } return m; }

const col = c => new THREE.Color(c), CC = { a: col('#7fcf4d'), b: col('#5cb544'), f: col('#3f9540'), sand: col('#f0dca0'), des: col('#eac479'), rock: col('#a99480'), rock2: col('#8d7b70'), snow: col('#f6fbff'), dirt: col('#d3ab6e'), deep: col('#3b8f9d'), stone: col('#b9b4a8') };
function landColor(x, z, h, ny, out) {
  out.copy(CC.a).lerp(CC.b, ss(.35, .65, fbm(x * .06, z * .06))).lerp(CC.f, forest(x, z) * .85).lerp(CC.des, desert(x, z));
  out.lerp(CC.dirt, ss(2.1, 1.2, pathD(x, z)) * .9); if (near('arena', x, z) < 20) out.lerp(CC.stone, .85);
  out.lerp(CC.sand, ss(1.9, 1, h)).lerp(CC.deep, ss(-.5, -4, h));
  out.lerp(CC.snow, ss(28, 34, h + fbm(x * .2, z * .2) * 6)); out.lerp(hash(Math.round(h * 1.1), 3) > .5 ? CC.rock : CC.rock2, ss(.78, .68, ny)); return out;
}
function makeLand(scene) {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, CELLS, CELLS); g.rotateX(-Math.PI / 2); const p = g.attributes.position, c = new Float32Array(p.count * 3), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { p.setY(i, HG[i]); const x = p.getX(i), z = p.getZ(i); landColor(x, z, HG[i], slope(x, z).ny, t); c.set([t.r, t.g, t.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.receiveShadow = true; scene.add(m); return m;
}
// 地図の絵
function makeMap(px) {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), im = g.createImageData(px, px), t = new THREE.Color();
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = (i / px - .5) * SIZE, z = (j / px - .5) * SIZE, h = ground(x, z), s = slope(x, z), o = (j * px + i) * 4;
    if (h < 0) t.set(h < -3 ? '#3aa0cf' : '#6cc6e0'); else landColor(x, z, h, s.ny, t).multiplyScalar(clamp(.95 - (s.gx + s.gz) * .22, .5, 1.25));
    const k = t.clone().convertLinearToSRGB(); im.data.set([clamp(k.r, 0, 1) * 255, clamp(k.g, 0, 1) * 255, clamp(k.b, 0, 1) * 255, 255], o);
  } g.putImageData(im, 0, 0); return c;
}
// 同じ形をまとめて描く。tpl=[形, 色, 位置, 大きさ][]
function scatter(scene, tpl, list) {
  const M = new THREE.Matrix4(), Q = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const [geo, color, pos, sc] of tpl) {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color, flatShading: true }), list.length); m.castShadow = m.receiveShadow = true;
    list.forEach((o, i) => { M.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(up, o.a), new THREE.Vector3(o.s, o.s, o.s)); Q.makeScale(...sc); Q.setPosition(...pos); m.setMatrixAt(i, M.multiply(Q)); });
    m.computeBoundingSphere(); scene.add(m);
  }
}
function makeNature(scene, solids) {
  const r = rng(4242), ico = new THREE.IcosahedronGeometry(1, 1), cone = new THREE.ConeGeometry(1, 1, 7), cyl = new THREE.CylinderGeometry(.8, 1, 1, 6), rock = new THREE.DodecahedronGeometry(1, 0), L = { tree: [], pine: [], rock: [], cactus: [] };
  const free = (x, z, m) => { for (const k in PLACE) if (Math.hypot(x - PLACE[k].x, z - PLACE[k].z) < PLACE[k].r + m) return false; return pathD(x, z) > 2.6; };
  for (let n = 0; n < 9500; n++) {
    const x = (r() - .5) * 280, z = (r() - .5) * 280, h = ground(x, z), s = slope(x, z), k = r(), a = r() * TAU; if (h < 2 || s.ny < .85 || !free(x, z, 1.5)) continue;
    const d = desert(x, z), f = forest(x, z), o = { x, y: h - .1, z, a, s: .8 + r() * .6 };
    if (d > .4) { if (k < .035) L.cactus.push(o); else if (k < .06) L.rock.push(o); }
    else if (h > 22) { if (k < .1) L.pine.push(o); else if (k < .14) L.rock.push(o); }
    else if (k < .034 + f * .15) { const all = L.tree; if (!all.some(t => Math.hypot(t.x - x, t.z - z) < 3)) (z < -30 ? L.pine : all).push(o); } else if (k > .985) L.rock.push(o);
  }
  scatter(scene, [[cyl, '#94623c', [0, 1.1, 0], [.26, 2.4, .26]], [ico, '#43a047', [0, 3.2, 0], [1.5, 1.3, 1.5]], [ico, '#5dbb4f', [.35, 4.1, .2], [1, .9, 1]]], L.tree);
  scatter(scene, [[cyl, '#7a5240', [0, .6, 0], [.22, 1.3, .22]], [cone, '#2c7f63', [0, 2, 0], [1.4, 2.2, 1.4]], [cone, '#35926f', [0, 3.2, 0], [1.05, 1.9, 1.05]], [cone, '#dff1f2', [0, 4.2, 0], [.68, 1.4, .68]]], L.pine);
  scatter(scene, [[rock, '#a59c92', [0, .5, 0], [1.1, .85, 1]]], L.rock);
  scatter(scene, [[cyl, '#4f9a52', [0, 1.2, 0], [.36, 2.6, .36]], [ico, '#4f9a52', [0, 2.5, 0], [.33, .3, .33]], [cyl, '#4f9a52', [.55, 1.6, 0], [.2, 1.1, .2]], [ico, '#ff7fa8', [0, 2.8, 0], [.16, .14, .16]]], L.cactus);
  for (const [k, rad, h] of [['tree', .34, 4.4], ['pine', .34, 4.6], ['rock', .95, 1.2], ['cactus', .45, 2.7]]) for (const o of L[k]) solids.push({ x: o.x, z: o.z, r: rad * o.s, top: o.y + h * o.s, h: h * o.s + 1, tree: k });
  return L;
}
// 草。プレイヤーのまわりだけに生やして、歩くと先へ回りこむ
const Grass = {
  n: 5200, w: 64, list: [],
  init(scene) {
    const g = new THREE.BufferGeometry(), v = []; for (let k = 0; k < 3; k++) { const a = k * 2.1, x = Math.cos(a) * .16, z = Math.sin(a) * .16, lx = Math.cos(a + 1.5) * .07, lz = Math.sin(a + 1.5) * .07; v.push(x - lx, 0, z - lz, x + lx, 0, z + lz, x * 1.8, .55 + k * .1, z * 1.8); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(9).fill([0, 1, 0]).flat(), 3));
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); this.u = { value: 0 }; m.onBeforeCompile = s => { s.uniforms.uT = this.u; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat w=sin(uT*2.1+instanceMatrix[3].x*.35+instanceMatrix[3].z*.22);transformed.x+=w*.22*position.y;transformed.z+=w*.1*position.y;transformed*=.72*smoothstep(3.,7.5,distance(cameraPosition,(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz));').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>'); };
    this.m = new THREE.InstancedMesh(g, m, this.n); this.m.frustumCulled = false; this.m.receiveShadow = true; scene.add(this.m); const r = rng(77); this.list = []; for (let i = 0; i < this.n; i++) this.list.push({ ox: r() * this.w, oz: r() * this.w, x: 1e9, z: 1e9, s: .7 + r() * .7, r: r() });
    this.o = new THREE.Object3D(); this.c = new THREE.Color();
  },
  put(i, q, on) { const o = this.o; o.position.set(q.x, on ? ground(q.x, q.z) - .02 : -50, q.z); o.scale.setScalar(on ? q.s : 0); o.rotation.y = q.r * 6; o.updateMatrix(); this.m.setMatrixAt(i, o.matrix); q.on = on; this.m.instanceMatrix.needsUpdate = true; },
  step(px, pz, t) {
    this.u.value = t; const w = this.w; let ch = false;
    this.list.forEach((q, i) => {
      const x = q.ox + Math.round((px - q.ox) / w) * w, z = q.oz + Math.round((pz - q.oz) / w) * w; if (x === q.x && z === q.z) return; q.x = x; q.z = z; const h = ground(x, z);
      const on = h > 1.6 && h < 27 && desert(x, z) < .4 && pathD(x, z) > 1.7 && near('arena', x, z) > 21 && near('camp', x, z) > 9 && slope(x, z).ny > .8; this.put(i, q, on);
      const fl = q.r > .955; this.c.set(fl ? ['#ffffff', '#ffd84a', '#ff8fb4'][i % 3] : '#6cc046'); if (!fl) this.c.lerp(CC.f, forest(x, z) * .7).multiplyScalar(.85 + q.s * .2); this.m.setColorAt(i, this.c); ch = true;
    }); if (ch) this.m.instanceColor.needsUpdate = true;
  },
  cut(x, z, r) { let n = 0; this.list.forEach((q, i) => { if (q.on && Math.hypot(q.x - x, q.z - z) < r) { this.put(i, q, false); n++; } }); return n; }
};
// 空と時間。t: 0=朝6時 .25=正午 .5=夕方6時 .75=真夜中
const Sky = {
  init(scene) {
    this.u = { a: { value: col('#fff') }, b: { value: col('#fff') }, s: { value: new THREE.Vector3() }, n: { value: 0 }, g: { value: col('#fff') } };
    this.m = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 a,b,s,g;uniform float n;varying vec3 p;void main(){vec3 d=normalize(p);vec3 c=mix(b,a,smoothstep(-.02,.55,d.y));float k=max(dot(d,s),0.);c+=g*(pow(k,9.)*.35+smoothstep(.9988,.9992,k)*1.5);float m=max(dot(d,-s),0.);c+=vec3(.9,.95,1.)*n*(smoothstep(.9985,.9989,m)+pow(m,60.)*.2);vec3 q=floor(d*110.);float h=fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);c+=step(.997,h)*n*smoothstep(.05,.3,d.y);gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` })); scene.add(this.m);
    this.hemi = new THREE.HemisphereLight('#e8f6ff', '#93a873', 2); this.sun = new THREE.DirectionalLight('#fff', 2.4); const c = this.sun.shadow; this.sun.castShadow = true; c.mapSize.setScalar(matchMedia('(pointer:coarse)').matches ? 1024 : 2048); c.bias = -.0006; c.normalBias = .05; Object.assign(c.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 130 }); scene.add(this.hemi, this.sun, this.sun.target); scene.fog = new THREE.Fog('#fff', 70, 270);
    const pu = new THREE.IcosahedronGeometry(1, 1), l = [], r = rng(9); for (let i = 0; i < 26; i++) { const x = (r() - .5) * 420, z = (r() - .5) * 420, y = 62 + r() * 26; for (let k = 0; k < 4; k++) l.push([x + k * 6, y + Math.sin(k * 2), z + r() * 4, 6 - Math.abs(k - 1.5) * 1.6]); }
    this.cl = new THREE.InstancedMesh(pu, new THREE.MeshLambertMaterial({ color: '#fff', emissive: '#7f93a8', emissiveIntensity: .5, fog: false, transparent: true, opacity: .9 }), l.length); const o = new THREE.Object3D(); l.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.scale.set(q[3], q[3] * .5, q[3] * .7); o.updateMatrix(); this.cl.setMatrixAt(i, o.matrix); }); this.cl.frustumCulled = false; scene.add(this.cl);
  },
  step(t, p, cam, wind, scene) {
    const e = Math.sin(t * TAU), n = ss(.08, -.22, e), d = Math.exp(-((e * 4.5) ** 2)), mix = (day, dusk, night) => col(day).lerp(col(dusk), d).lerp(col(night), n);
    this.u.a.value.copy(mix('#2c8fe6', '#5a6fc4', '#0c1640')); this.u.b.value.copy(mix('#c4ecfb', '#ffb877', '#33508c')); this.u.g.value.copy(mix('#ffe9b0', '#ff9a4a', '#000000')); this.u.n.value = n; const s = this.u.s.value.set(Math.cos(t * TAU), e, .45).normalize();
    scene.fog.color.copy(this.u.b.value); this.m.position.copy(cam); this.hemi.intensity = lerp(1.9, 1.25, n); this.hemi.color.copy(mix('#eaf7ff', '#ffd9bd', '#8aa6ff')); const up = e > -.04 ? s : s.clone().negate(); this.sun.intensity = lerp(2.5, 1.1, n) * ss(0, .16, Math.abs(e + .04)); this.sun.color.copy(mix('#fff4da', '#ffb070', '#a9c0ff'));
    this.sun.target.position.copy(p); this.sun.position.set(p.x + up.x * 55, p.y + Math.max(up.y, .28) * 55, p.z + up.z * 55); this.cl.position.x = ((wind * 2 + 200) % 400) - 200;
  }
};
