// 進行・画面・UI
const cv = document.getElementById('screen'), ctx = cv.getContext('2d');
const [wc, wg] = mkCanvas(VW, VH); // 480x270の世界。2倍にして960x540へ
const SW = 960, SH = 540;
const RED = '#e03a34', GOLD = '#ffd84a', CREAM = '#fff6e0', NAVY = '#1c1838';

function label(s, x, y, c = CREAM, size = 16, align = 'left', edge = INK) {
  ctx.font = size + 'px DotL, DotJ, monospace'; ctx.textAlign = align; ctx.textBaseline = 'top';
  if (edge) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size / 6); ctx.strokeStyle = edge; ctx.strokeText(s, x, y); }
  ctx.fillStyle = c; ctx.fillText(s, x, y);
}
function panel(x, y, w, h, c = NAVY) { box(ctx, x, y, w, h, INK); box(ctx, x + 2, y + 2, w - 4, h - 4, CREAM); box(ctx, x + 6, y + 6, w - 12, h - 12, c); }
function pressed(...a) { return Input.any(...a); }

// ---- ステージの世界 ----
const W = {
  fighters: [], players: [], objs: [], fx: [], camX: 0, time: 0, shake: 0, slow: 0, freeze: false,
  load(i) {
    const s = STAGES[i]; this.stage = s; this.fighters = this.players.slice(); this.objs = s.props.map(p => new Obj(p[0], p[1], p[2])); this.fx = [];
    this.camX = 0; this.wave = 0; this.fighting = false; this.goT = 0; this.done = false; this.slow = 0; this.shake = 0; this.queue = [];
    this.scene = scenery(s.scene, s.w);
    this.players.forEach((p, k) => this.reset(p, 50 + k * 34, 200 + k * 24));
  },
  reset(p, x, y) { Object.assign(p, { x, y, z: 0, vx: 0, vy: 0, vz: 0, state: 'idle', t: 0, hold: null, holder: null, missile: null, inv: 90, dir: 1, hp: p.maxhp, stop: 0, chain: 0, juggled: 0, victory: false, buf: null, say: null }); p.sp = Math.max(p.sp, 50); },
  addPlayer(dev) {
    const n = this.players.length, sv = Game.save.p[n] || { stats: { punch: 0, kick: 0, speed: 0 }, maxhp: 100 };
    const p = new Fighter({ player: n + 1, team: 0, look: ['kenta', 'daigo'][n], name: ['ケンタ', 'ダイゴ'][n], dev, moves: Game.save.moves, stats: { ...sv.stats }, maxhp: sv.maxhp, hp: sv.maxhp, sp: 50 });
    this.players.push(p); this.fighters.push(p); return p;
  },
  spawn(type, side, i) {
    const d = FOES[type], k = (1 + Game.stage * 0.16) * (this.players.length > 1 ? 1.3 : 1);
    const f = new Fighter({ ...d, type, team: 1, big: !!LOOKS[d.look].big, moves: d.moves, x: side > 0 ? this.camX + VW + 24 + i * 22 : this.camX - 24 - i * 22, y: rnd(FLOOR_TOP + 6, FLOOR_BOT - 4), dir: -side, inside: false });
    f.hp = f.maxhp = Math.round(d.hp * (d.boss ? (this.players.length > 1 ? 1.4 : 1) : k)); f.aiT = rnd(30, 90);
    if (d.carry && Math.random() < 0.7) { const o = new Obj(d.carry, f.x, f.y); o.holder = f; f.hold = o; this.objs.push(o); }
    this.fighters.push(f); return f;
  },
  startWave() {
    const w = this.stage.waves[this.wave]; this.fighting = true; this.goT = 0;
    const make = () => w.foes.map((t, i) => this.spawn(t, w.boss || i % 3 !== 2 ? 1 : -1, i));
    if (w.boss) {
      const fs = make(); Sound.play('boss');
      fs.forEach((f, i) => { if (f.boss) { f.x = this.camX + VW - 70 + i * 36; f.y = 205 + i * 26; f.inside = true; } });
      if (this.talked !== w) { this.talked = w; Game.talk(w.talk, () => { }); } // 再挑戦のときは会話を省略
    } else { const fs = make(); if (Math.random() < 0.9) fs[0].bubble(pickOne(TAUNT.start), 150); }
  },
  onKO(f) {
    if (f.player) { return; }
    f.bubble(f.boss ? '…まいった！' : pickOne(TAUNT.ko), 80);
    let left = f.yen; const n = f.boss ? 8 : 3;
    for (let i = 0; i < n; i++) { const y = Math.max(10, Math.round(left / n / 10) * 10); this.objs.push(new Obj(y >= 100 ? 'coin3' : y >= 40 ? 'coin2' : 'coin1', f.x, f.y, { pickup: 1, yen: y, z: 6, vz: rnd(2, 4), vx: rnd(-1.6, 1.6), vy: rnd(-.5, .5), keep: f.boss })); }
    if (!f.boss && Math.random() < 0.13) this.drop(f.x, f.y);
    if (f.boss && this.fighters.every(o => !o.boss || o.hp <= 0)) for (const o of this.fighters) if (!o.player && !o.boss && o.hp > 0) { o.hp = 0; o.set('air'); o.vz = 3; o.vx = o.dir * -2; }
  },
  drop(x, y) { const k = Math.random() < 0.7 ? 'onigiri' : 'meat'; this.objs.push(new Obj(k, x, y, { pickup: 1, heal: k === 'meat' ? 50 : 25, z: 6, vz: 3 })); },
  breakObj(o, quiet) {
    if (o.gone) return; o.gone = true; if (o.holder) { o.holder.hold = null; o.holder = null; }
    Sound.fx('crash'); const c = { trash: '#5a8ac8', crate: '#c08a4a', drum: '#c84a34', desk: '#d8a860', bat: '#c98a4a', pipe: '#8f9aa8' }[o.kind] || '#999';
    for (let i = 0; i < 12; i++) this.fx.push({ k: 'bit', x: o.x, y: o.y, z: o.z + 12, vx: rnd(-2.4, 2.4), vz: rnd(1, 4), c: i % 3 ? c : shade(c, .4), t: 0 });
    if (!quiet) { if (Math.random() < 0.45) this.drop(o.x, o.y); else this.objs.push(new Obj('coin2', o.x, o.y, { pickup: 1, yen: 50, z: 6, vz: 3 })); }
  },
  spark(x, y, z, c, big) { this.fx.push({ k: 'spark', x, y, z, c, big, t: 0, a: rnd(0, 6) }); },
  dust(x, y) { for (let i = 0; i < 5; i++) this.fx.push({ k: 'dust', x: x + rnd(-8, 8), y, z: rnd(0, 3), vx: rnd(-.7, .7), t: rnd(0, 6) }); },
  pop(x, y, z, s, c) { this.fx.push({ k: 'pop', x, y, z, s, c, t: 0 }); },
  shock(f, m) {
    this.fx.push({ k: 'shock', x: f.x + f.dir * 10, y: f.y, r: m.shock, t: 0 }); this.dust(f.x, f.y);
    for (const o of this.fighters) if (o.team !== f.team && o.hp > 0 && o.z < 10 && !o.holder && !f.hits.has(o.id) && Math.hypot(o.x - f.x - f.dir * 10, (o.y - f.y) * 1.8) < m.shock) { f.hits.set(o.id, 1); if (o.hurt(f, { dmg: m.dmg * f.pow * 0.8 * (1 + (f.stats[m.stat] || 0) * 0.1), launch: m.launch, big: 1 })) f.addCombo(); }
  },
  shopNear(p) { return !this.fighting && this.stage.shops.find(s => Math.abs(p.x - s.x) < 24 && p.y < FLOOR_TOP + 18); },
  step() {
    this.time++; if (this.shake > 0) this.shake--; if (this.goT > 0) this.goT--;
    if (this.slow > 0) { this.slow--; if (this.time % 3) { this.stepFx(); return; } }
    if (!this.fighting) for (const p of this.players) if (p.free && !p.hold && p.dev.hit('grab') && this.shopNear(p)) { Game.openShop(this.shopNear(p), p); return; }
    for (const f of this.fighters) f.step();
    for (const o of this.objs) o.step();
    this.objs = this.objs.filter(o => !o.gone);
    this.stepFx();
    this.fighters = this.fighters.filter(f => f.player || f.state !== 'dead' || f.t < 80);
    // カメラ
    const live = this.players.filter(p => p.alive), w = this.stage.waves[this.wave], lim = w ? w.x - VW : this.stage.w - VW;
    if (live.length && !this.fighting) {
      const xs = live.map(p => p.x), want = clamp((Math.min(...xs) + Math.max(...xs)) / 2 - VW * 0.45, 0, Math.max(0, lim));
      this.camX += clamp((want - this.camX) * 0.12, -4, 4);
      if (w && this.camX >= lim - 1.5) { this.camX = lim; this.startWave(); }
    }
    if (this.fighting && !this.fighters.some(f => !f.player && f.hp > 0)) {
      this.clearT = (this.clearT || 0) + 1;
      if (this.clearT > 40) {
        this.clearT = 0; this.fighting = false; this.wave++; this.goT = 240;
        for (const p of this.players) if (!p.alive) { this.reset(p, this.camX + 60, 210); p.hp = Math.round(p.maxhp * 0.4); p.bubble('まだまだァ！', 90); }
        if (this.stage.waves[this.wave]?.boss) this.objs.push(new Obj('meat', this.camX + VW / 2, 210, { pickup: 1, heal: 50, z: 60, keep: 1 })); // ボス前の差し入れ
        Game.persist(); if (w.boss) { this.goT = 0; Game.stageClear(); }
      }
    } else this.clearT = 0;
    if (!live.length && this.players.every(p => p.state === 'dead' && p.t > 70)) Game.over();
  },
  stepFx() {
    for (const e of this.fx) { e.t++; if (e.vx) e.x += e.vx; if (e.k === 'bit') { e.vz -= .2; e.z = Math.max(0, e.z + e.vz); } }
    const life = { spark: 14, dust: 22, pop: 60, ring: 20, warn: 10, shock: 20, bit: 50, ghost: 24 }; this.fx = this.fx.filter(e => e.t < life[e.k]);
  },
  draw() {
    const g = wg, cam = Math.round(this.camX), sc = this.scene;
    g.drawImage(sc.sky, 0, 0); g.drawImage(sc.far, -Math.round(cam * 0.3), 0);
    const sy = this.shake ? Math.round(Math.sin(this.time * 2.1) * this.shake * 0.5) : 0;
    g.save(); g.translate(-cam, sy); g.drawImage(sc.near, 0, 0);
    if (this.stage.scene === 'river') for (let i = 0; i < 14; i++) { const x = cam + (i * 53 + Math.sin(this.time / 40 + i) * 8) % VW; box(g, x | 0, 116 + (i * 17) % 28, 9, 1, '#e8fbff'); }
    for (const s of this.stage.shops) if (s.yatai) this.yatai(g, s);
    const list = [...this.fighters.map(f => ({ y: f.y, f })), ...this.objs.filter(o => !(o.holder && o.weapon)).map(o => ({ y: o.y, o }))].sort((a, b) => a.y - b.y);
    g.fillStyle = '#1a102055';
    for (const { f, o } of list) { const e = f || o; if (e.holder) continue; const r = (f ? (f.big ? 13 : 10) : 9) * (1 - Math.min(.5, e.z / 120)); g.beginPath(); g.ellipse(Math.round(e.x), Math.round(e.y), r, r * .32, 0, 0, 7); g.fill(); }
    for (const e of this.fx) if (e.k === 'shock') { g.strokeStyle = e.t % 4 < 2 ? '#fff' : GOLD; g.lineWidth = 3; g.beginPath(); g.ellipse(e.x, e.y, e.r * (e.t + 4) / 20, e.r * (e.t + 4) / 36, 0, 0, 7); g.stroke(); }
    for (const { f, o } of list) if (f) this.drawFighter(g, f); else this.drawObj(g, o);
    for (const e of this.fx) this.drawFx(g, e);
    if (this.stage.scene === 'school') for (let i = 0; i < 22; i++) { const t = this.time * (.5 + i % 3 * .2) + i * 97; box(g, cam + VW - ((t * 1.3 + i * 31) % (VW + 20)) | 0, (t * .7 + Math.sin(t / 20) * 8) % VH | 0, 3, 2, i % 2 ? '#ffc8dc' : '#f8a8c8'); }
    g.restore();
  },
  yatai(g, s) {
    const x = s.x - 44, y = 84, c = s.name.includes('購買') ? '#2a6ab8' : '#c8302a'; box(g, x + 4, y + 20, 4, 58, '#6a3a24'); box(g, x + 80, y + 20, 4, 58, '#6a3a24'); box(g, x + 8, y + 20, 72, 32, '#ffdf98'); box(g, x + 4, y + 48, 82, 26, '#9a5a30'); box(g, x + 4, y + 48, 82, 4, '#d89858'); box(g, x + 14, y + 74, 12, 8, INK); box(g, x + 62, y + 74, 12, 8, INK);
    box(g, x - 5, y - 1, 98, 23, INK); for (let i = 0; i < 8; i++) box(g, x - 4 + i * 12, y, 12, 18, i % 2 ? '#fff4e0' : c); box(g, x + 12, y + 1, 64, 18, c); text(g, s.name.includes('たこ') ? 'たこ八' : s.name.includes('購買') ? '購買部' : 'らーめん', s.x, y + 2, '#fff', 16, 'center');
    drawSprite(g, 'oldlady', 'idle0', s.x + 4, y + 62, -1); box(g, x + 4, y + 52, 82, 22, '#9a5a30'); box(g, x + 4, y + 50, 82, 3, '#d89858'); box(g, x + 92, y + 24, 9, 13, '#e8402c'); box(g, x + 93, y + 28, 7, 2, '#ffcf70');
  },
  drawFighter(g, f) {
    if (f.state === 'dead' && !f.player && f.t > 30 && f.t % 6 < 3) return;
    if (f.inv > 0 && f.player && !this.freeze && f.state !== 'getup' && this.time % 6 < 3) return;
    const pose = f.pose(), low = pose === 'down' ? 12 : 0, spin = f.state === 'attack' && f.move.spin ? (Math.floor(f.t / 4) % 4 < 2 ? 1 : -1) : f.dir;
    const jx = f.stop > 0 && f.state !== 'attack' ? (f.stop % 2 ? 1 : -1) : 0;
    let x = f.x + jx, y = f.y - f.z + low - (f.state === 'held' ? 4 : 0);
    const bat = f.hold && f.hold.weapon && !f.hold.gone;
    if (bat && pose === 'swing0') this.weapon(g, f, -9, -34, -2.2);
    drawSprite(g, f.look, pose, x, y, spin, f.flash > 2);
    if (bat && pose !== 'swing0') { const w = P[pose] || P.idle0, h = w.fh; this.weapon(g, f, h[0], h[1], pose === 'swing1' ? 0.1 : -1.1); }
    if (f.state === 'hurt' && f.stun > 40) for (let i = 0; i < 3; i++) { const a = this.time / 8 + i * 2.1; box(g, f.x + Math.cos(a) * 12 | 0, f.y - 42 + Math.sin(a) * 3 | 0, 3, 3, GOLD); }
  },
  weapon(g, f, hx, hy, a) { g.save(); g.translate(Math.round(f.x + hx * f.dir), Math.round(f.y - f.z + hy)); g.scale(f.dir, 1); g.rotate(a); g.drawImage(itemSprite(f.hold.kind), -8, -14); g.restore(); },
  drawObj(g, o) {
    if (o.pickup && !o.keep && o.t > 700 && o.t % 8 < 4) return;
    const x = Math.round(o.x + (o.shakeT ? (o.shakeT % 2 ? 1 : -1) : 0)), base = o.holder ? (o.kind === 'stone' ? 28 : 34) : o.weapon ? -10 : o.small ? -8 : 0;
    let y = Math.round(o.y - o.z - base) - 27; const bob = o.pickup ? 1 : 0;
    if (o.thrown) { g.save(); g.translate(x, y + 16); g.rotate(o.t * .35 * o.dir); g.drawImage(itemSprite(o.kind), -16, -16); g.restore(); } else g.drawImage(itemSprite(o.kind), x - 16, y + bob);
  },
  drawFx(g, e) {
    const x = Math.round(e.x), y = Math.round(e.y - (e.z || 0));
    if (e.k === 'spark') { const n = e.big ? 8 : 6, r = (e.big ? 6 : 3) + e.t * (e.big ? 1.9 : 1.2); if (e.t < 4) { const q = e.big ? 9 : 5; box(g, x - q, y - 2, q * 2, 4, '#fff'); box(g, x - 2, y - q, 4, q * 2, '#fff'); } for (let i = 0; i < n; i++) { const a = e.a + i * 6.28 / n, s = e.t < 8 ? 3 : 2; box(g, x + Math.cos(a) * r | 0, y + Math.sin(a) * r | 0, s, s, i % 2 ? e.c : '#ff8a3a'); } }
    if (e.k === 'dust') { const s = Math.max(1, 5 - e.t / 5 | 0); box(g, x, y - (e.t / 5 | 0) - 2, s, s, '#efe4d8cc'); }
    if (e.k === 'bit') box(g, x, y, 3, 3, e.c);
    if (e.k === 'ring') { g.strokeStyle = e.c; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5 + e.t * 1.8, 0, 7); g.stroke(); }
    if (e.k === 'warn' && e.t < 5) { box(g, e.f.x - 2 | 0, e.f.y - 66 | 0, 4, 9, RED); box(g, e.f.x - 2 | 0, e.f.y - 55 | 0, 4, 3, RED); }
    if (e.k === 'ghost') { g.globalAlpha = 1 - e.t / 24; drawSprite(g, e.look, e.pose, x, y, e.dir); g.globalAlpha = 1; }
  },
  // 2倍解像度の文字まわり
  drawOverlay() {
    const X = x => (x - this.camX) * 2;
    for (const e of this.fx) if (e.k === 'pop') label(e.s, X(e.x), (e.y - e.z) * 2 - e.t, e.c, 16, 'center');
    for (const f of this.fighters) if (f.say) {
      ctx.font = '16px DotL, DotJ, monospace'; const w = ctx.measureText(f.say.s).width + 20, low = ['down', 'dead', 'air'].includes(f.state);
      const x = clamp(X(f.x) - w / 2, 6, SW - w - 6), y = Math.max(92, (f.y - f.z) * 2 - (low ? 74 : f.big ? 136 : 122));
      box(ctx, x, y, w, 28, INK); box(ctx, x + 2, y + 2, w - 4, 24, '#fff'); const tx = clamp(X(f.x), x + 8, x + w - 14); box(ctx, tx - 2, y + 26, 10, 6, INK); box(ctx, tx, y + 24, 6, 6, '#fff'); label(f.say.s, x + 10, y + 5, INK, 16, 'left', null);
    }
    if (!W.freeze) for (const p of this.players) { const s = p.alive && this.shopNear(p); if (s) label(Input.label(p.dev, 'grab') + '：店にはいる', X(s.x), 132, GOLD, 16, 'center'); }
  },
};

// ---- 進行 ----
const FRESH = () => ({ stage: 0, money: 0, moves: { barrage: 1 }, p: [], cleared: false });
const Game = {
  mode: 'load', stage: 0, money: 0, save: FRESH(), t: 0, menu: 0, dialog: null, pause: null, shop: null, fade: 0,
  persist() {
    this.save.money = this.money; this.save.stage = this.stage;
    W.players.forEach((p, i) => { this.save.p[i] = { stats: { ...p.stats }, maxhp: p.maxhp }; }); store.set('save', this.save);
  },
  go(mode) { this.mode = mode; this.t = 0; this.menu = 0; this.fade = 16; },
  title() { this.go('title'); W.players = []; this.pause = null; this.dialog = null; this.shop = null; Sound.play('title'); this.hasSave = !!store.get('save', null); this.menu = this.hasSave ? 1 : 0; },
  begin(dev, fresh, stage) {
    this.save = fresh ? FRESH() : { ...FRESH(), ...store.get('save', {}) }; this.money = this.save.money; this.stage = clamp(stage ?? this.save.stage, 0, STAGES.length - 1);
    W.players = []; W.fighters = []; W.addPlayer(dev); this.startStage();
  },
  startStage() { W.load(this.stage); this.persist(); this.go('card'); Sound.play(null); this.dialog = null; },
  talk(lines, then) { this.dialog = { lines, i: 0, n: 0, then }; W.freeze = true; },
  stageClear() {
    Sound.play(null); Sound.fx('clear'); for (const p of W.players) { p.dropHold(); if (p.free) p.set('idle'); p.vx = p.vy = 0; p.victory = true; p.bubble('よっしゃあ！', 120); }
    this.clearing = 1;
  },
  over() { this.go('over'); Sound.play(null); Sound.fx('over'); },
  openShop(s, p) { this.shop = { s, p, i: 0, msg: 'いらっしゃい！ なんにする？' }; Sound.fx('ok'); Sound.play('shop'); p.vx = p.vy = 0; p.set('idle'); },

  step() {
    this.t++; if (this.fade > 0) this.fade--;
    this['step_' + this.mode]?.();
  },
  step_title() {
    const list = this.titleItems();
    const mv = (pressed('down') ? 1 : 0) - (pressed('up') ? 1 : 0); if (mv) { this.menu = (this.menu + mv + list.length) % list.length; Sound.fx('cursor'); }
    const it = list[this.menu], lr = (pressed('right') ? 1 : 0) - (pressed('left') ? 1 : 0);
    if (it.k === 'stage' && lr) { this.pick = clamp((this.pick || 0) + lr, 0, STAGES.length - 1); Sound.fx('cursor'); }
    const d = pressed('start', 'jump', 'punch', 'kick'); if (!d || this.t < 10) return;
    Sound.fx('ok');
    if (it.k === 'new') this.begin(d, true); else if (it.k === 'load') this.begin(d, false); else if (it.k === 'stage') this.begin(d, false, this.pick || 0);
    else if (it.k === 'help') this.go('help'); else if (it.k === 'config') { this.go('config'); this.cfgDev = d; this.cfg = null; } else if (it.k === 'opt') { this.go('option'); }
  },
  titleItems() {
    const l = [{ k: 'new', s: 'はじめから' }]; if (this.hasSave) l.push({ k: 'load', s: 'つづきから' });
    if (store.get('save', {})?.cleared) l.push({ k: 'stage', s: 'ステージ ◀' + STAGES[this.pick || 0].name + '▶' });
    l.push({ k: 'help', s: 'あそびかた' }, { k: 'config', s: 'ボタンせってい' }, { k: 'opt', s: 'おんりょう' }); return l;
  },
  step_help() { if (this.t > 8 && pressed('start', 'jump', 'kick', 'punch')) { Sound.fx('ok'); this.leaveSub(); } },
  leaveSub() { if (this.back) { this.mode = this.back; this.back = null; } else { this.go('title'); } },
  step_option() {
    const m = (pressed('down') || pressed('up')) ? 1 : 0; if (m) { this.menu ^= 1; Sound.fx('cursor'); }
    const lr = (pressed('right') ? 1 : 0) - (pressed('left') ? 1 : 0), k = this.menu ? 'se' : 'bgm';
    if (lr) { Sound.vol[k] = clamp(Sound.vol[k] + lr, 0, 10); Sound.applyVol(); Sound.fx('coin'); }
    if (this.t > 8 && pressed('start', 'jump', 'kick', 'punch')) { Sound.fx('ok'); this.leaveSub(); }
  },
  step_config() {
    const pads = [...Input.devices.values()].filter(d => d.pad && d.connected);
    if (!pads.length) { if (this.t > 8 && pressed('start', 'jump', 'kick', 'punch')) this.go('title'); return; }
    if (!this.cfg) { // 設定したいパッドのボタンを押してもらう。離すまで待つ
      if (this.t < 20) return;
      const d = pads.find(p => p.rawEdge != null); if (d) { this.cfg = { d, i: 0, map: {}, wait: 14 }; Sound.fx('ok'); }
      else if (Input.devices.get('kb').hit('start')) this.go('title'); return;
    }
    const c = this.cfg; if (c.wait > 0) { c.wait--; return; }
    if (!c.d.connected) { this.go('title'); return; }
    const b = c.d.rawEdge; if (b == null) return;
    if (c.d.standard && b >= 12 && b <= 15) return; // 十字キーは割り当て対象外
    if (Object.values(c.map).includes(b)) { Sound.fx('no'); return; }
    c.map[CONFIGURABLE[c.i++]] = b; Sound.fx('coin'); c.wait = 8;
    if (c.i >= CONFIGURABLE.length) { Input.setMap(c.d.name, c.map); Sound.fx('clear'); this.go('title'); }
  },
  step_card() {
    if (this.t > 150 || (this.t > 25 && pressed('start', 'jump', 'punch', 'kick'))) { this.go('play'); W.freeze = false; this.clearing = 0; Sound.play(W.stage.song); this.talk(W.stage.intro, () => { }); }
  },
  step_play() {
    if (this.pause) return this.stepPause();
    if (this.shop) return this.stepShop();
    const ps = W.players, used = new Set(ps.map(p => p.dev));
    for (const d of Input.devices.values()) if (!used.has(d) && d.connected) {
      const lost = ps.find(p => !p.dev.connected), act = ACTIONS.some(a => a !== 'start' && d.hit(a));
      if (lost && (act || d.hit('start'))) { lost.dev = d; return; }
      if (d.hit('start') && ps.length < 2 && !this.dialog && !this.clearing) { const p = W.addPlayer(d); W.reset(p, clamp(ps[0].x - 30, W.camX + 20, W.camX + VW - 20), clamp(ps[0].y + 16, FLOOR_TOP, FLOOR_BOT)); p.bubble('待たせたな！', 90); Sound.fx('ok'); return; }
      if (act && ps.length === 1) ps[0].dev = d; // ひとりの時は触ったほうの機器で操作
    }
    if (ps.some(p => !p.dev.connected)) { this.pause = { i: 0, lost: 1 }; return; }
    if (this.dialog) {
      const D = this.dialog, s = D.lines[D.i][1];
      if (D.n < s.length) { D.n += 0.6; if (Math.floor(D.n) % 3 === 0 && D.n % 1 < .6) Sound.fx('text'); }
      if (pressed('jump', 'punch', 'kick', 'start')) { if (D.n < s.length) D.n = s.length; else if (++D.i >= D.lines.length) { this.dialog = null; W.freeze = false; for (const p of ps) p.buf = null; D.then(); } else { D.n = 0; Sound.fx('cursor'); } Input.consume(); }
      W.step(); return;
    }
    if (ps.some(p => p.dev.hit('start')) && !this.clearing) { this.pause = { i: 0 }; Sound.fx('cursor'); return; }
    if (this.clearing) {
      this.clearing++;
      if (this.clearing === 170) { this.talk(W.stage.outro, () => { this.stage++; if (this.stage >= STAGES.length) { this.stage = STAGES.length - 1; this.save.cleared = true; this.persist(); this.go('ending'); Sound.play('ending'); } else this.startStage(); }); }
      W.freeze = true;
    }
    W.step();
  },
  pauseItems() { return ['つづける', 'あそびかた', 'おんりょう', ...(W.players.length > 1 ? ['2Pをやめる'] : []), 'タイトルへもどる']; },
  stepPause() {
    const P = this.pause, L = this.pauseItems();
    const ps = W.players, lost = ps.find(p => !p.dev.connected);
    if (lost) { for (const d of Input.devices.values()) if (d.connected && !ps.some(p => p.dev === d) && ACTIONS.some(a => d.hit(a))) { lost.dev = d; this.pause = { i: 0 }; return; } }
    const mv = (pressed('down') ? 1 : 0) - (pressed('up') ? 1 : 0); if (mv) { P.i = (P.i + mv + L.length) % L.length; Sound.fx('cursor'); }
    if (pressed('start')) { this.pause = lost ? this.pause : null; return; }
    if (pressed('kick')) { if (!lost) this.pause = null; return; }
    if (!pressed('jump', 'punch')) return; Sound.fx('ok');
    const s = L[P.i];
    if (s === 'つづける') { if (!lost) this.pause = null; for (const p of ps) p.buf = null; Input.consume(); } else if (s === 'あそびかた') { this.back = 'play'; this.mode = 'help'; this.t = 0; } else if (s === 'おんりょう') { this.back = 'play'; this.mode = 'option'; this.t = 0; this.menu = 0; }
    else if (s === '2Pをやめる') { const p = ps.pop(); p.dropHold(); if (p.holder) { p.holder.hold = null; } W.fighters = W.fighters.filter(f => f !== p); this.pause = null; } else { this.persist(); this.title(); }
  },
  stepShop() {
    const S = this.shop, L = S.s.goods, d = S.p.dev, n = L.length + 1;
    const mv = (d.hit('down') ? 1 : 0) - (d.hit('up') ? 1 : 0); if (mv) { S.i = (S.i + mv + n) % n; Sound.fx('cursor'); }
    const leave = () => { this.shop = null; Sound.play(W.stage.song); S.p.buf = null; this.persist(); Input.consume(); };
    if (d.hit('kick') || d.hit('start')) return leave();
    if (!d.hit('jump') && !d.hit('punch')) return;
    if (S.i === L.length) return leave();
    const g = GOODS[L[S.i]], p = S.p;
    if (g.move && this.save.moves[g.move]) { S.msg = 'その本は もう読んだだろ？'; Sound.fx('no'); return; }
    if (g.stat && g.stat !== 'tough' && p.stats[g.stat] >= 10) { S.msg = 'もう じゅうぶん つよいよ！'; Sound.fx('no'); return; }
    if (g.hp && p.hp >= p.maxhp) { S.msg = 'おなか いっぱいだろ？'; Sound.fx('no'); return; }
    if (this.money < g.yen) { S.msg = 'お金が たりないよ！'; Sound.fx('no'); return; }
    this.money -= g.yen; Sound.fx('eat');
    if (g.hp) p.hp = Math.min(p.maxhp, p.hp + g.hp); else if (g.stat === 'tough') { p.maxhp += 15; p.hp += 15; } else if (g.stat) p.stats[g.stat]++; else this.save.moves[g.move] = 1;
    S.msg = g.move ? 'わざを おぼえた！' : 'まいど！ ' + g.d + ' だ！'; this.persist();
  },
  step_over() {
    if (this.t < 60) return; const mv = pressed('up', 'down'); if (mv) { this.menu ^= 1; Sound.fx('cursor'); }
    if (!pressed('jump', 'punch', 'start')) return; Sound.fx('ok');
    if (this.menu) { this.money = Math.floor(this.money / 2); this.persist(); return this.title(); }
    this.money = Math.floor(this.money / 2);
    const w = W.wave; W.fighters = W.players.slice(); W.objs = W.objs.filter(o => !o.pickup); for (const o of W.objs) if (o.holder) o.holder = null;
    W.fighting = false; W.clearT = 0; W.wave = w; W.freeze = false; W.slow = 0; const x = Math.max(60, STAGES[this.stage].waves[w].x - VW - 60 + 60); W.camX = Math.max(0, x - 200);
    W.players.forEach((p, i) => W.reset(p, W.camX + 90 + i * 30, 205 + i * 20)); this.go('play'); Sound.play(W.stage.song); this.persist();
  },
  step_ending() { if (this.t > 240 && pressed('start', 'jump', 'punch')) this.title(); },

  // ---- 描画 ----
  draw() {
    ctx.imageSmoothingEnabled = false;
    this['draw_' + this.mode]?.();
    if (this.fade > 0) { ctx.globalAlpha = this.fade / 16; box(ctx, 0, 0, SW, SH, INK); ctx.globalAlpha = 1; }
  },
  blit() { ctx.drawImage(wc, 0, 0, SW, SH); },
  backdrop(key, cam) { const s = scenery(key, STAGES.find(q => q.scene === key).w); wg.drawImage(s.sky, 0, 0); wg.drawImage(s.far, -Math.round(cam * .3), 0); wg.drawImage(s.near, -Math.round(cam), 0); },
  hero(look, pose, x, y, k, dir = 1) { const c = sprite(look, pose); ctx.save(); ctx.translate(x, y); ctx.scale(dir * k, k); ctx.drawImage(c, -OX, -OY); ctx.restore(); },
  draw_title() {
    this.backdrop('town', 900 + Math.sin(this.t / 500) * 250); this.blit();
    ctx.fillStyle = '#e03a34'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(SW, 0); ctx.lineTo(SW, 128); ctx.lineTo(0, 196); ctx.fill(); ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(0, 196); ctx.lineTo(SW, 128); ctx.lineTo(SW, 138); ctx.lineTo(0, 208); ctx.fill();
    ctx.save(); ctx.translate(SW / 2, 92); ctx.rotate(-0.07); label('放課後', -410, -14, CREAM, 48, 'left', INK); ctx.lineJoin = 'round';
    label('ばんちょう伝', 60, -54, GOLD, 96, 'center', INK); ctx.restore();
    label('〜 うばわれた 伝説のやきそばパン 〜', 640, 178, CREAM, 16, 'center');
    const b = Math.floor(this.t / 30) % 2; this.hero('thug', 'fly', 868, 440 - Math.abs(Math.sin(this.t / 40)) * 50, 4, -1); this.hero('daigo', b ? 'idle0' : 'idle1', 128, 520, 6); this.hero('kenta', this.t % 160 < 40 ? 'upper' : b ? 'idle1' : 'idle0', 292, 530, 7);
    const L = this.titleItems(), h = L.length * 32 + 28, x = 470, y = 226; panel(x, y, 316, h);
    L.forEach((it, i) => { if (i === this.menu) box(ctx, x + 10, y + 12 + i * 32, 296, 30, RED); label(it.s, x + 44, y + 19 + i * 32, i === this.menu ? '#fff' : CREAM, 16, 'left', null); if (i === this.menu) label('▶', x + 20, y + 19 + i * 32, GOLD, 16, 'left', null); });
    const pad = Input.hasPad(); label(pad ? 'コントローラー OK！' : 'コントローラーをつないで ボタンを押してね', x + 158, y + h + 10, pad ? '#9af08a' : GOLD, 16, 'center');
    if (Sound.muted && this.t % 60 < 44) label('音を出すには 画面を1回クリック', x + 158, y + h + 34, CREAM, 16, 'center');
    label('F：全画面', SW - 12, SH - 26, CREAM, 16, 'right');
  },
  draw_help() {
    box(ctx, 0, 0, SW, SH, '#b8302c'); for (let i = 0; i < SW; i += 48) box(ctx, i, 0, 24, SH, '#c03a34');
    label('あそびかた', 40, 24, CREAM, 32); panel(32, 72, 896, 420); const d = Input.lastDevice, B = a => Input.label(d, a);
    const L = [['いどう', d?.pad ? 'スティック / 十字キー' : '矢印キー / WASD', 'おなじ方向に2回で ダッシュ'], ['パンチ', B('punch'), 'つづけて押すと 3れんげき'], ['キック', B('kick'), 'たおれた敵にも あたる'], ['ジャンプ', B('jump'), '空中で パンチ・キック'], ['つかむ', B('grab'), 'ひるんだ敵・たおれた敵・物を 持って なげる'], ['ガード', B('guard'), 'ギリギリで受けると 敵が ふらつく'], ['ひっさつ', B('special'), '青いゲージを つかう。店の本で わざが ふえる'], ['ダッシュ', B('dash'), 'ダッシュ中の パンチ・キックは とくべつ']];
    L.forEach((r, i) => { const y = 94 + i * 38; label(r[0], 60, y, GOLD, 16, 'left', null); label(r[1], 168, y, '#fff', 16, 'left', null); label(r[2], 410, y, CREAM, 16, 'left', null); });
    label('ふたりで あそぶ：プレイ中に もう1台の スタートを押す', 60, 406, '#9af08a', 16, 'left', null); label('敵をたおして お金をあつめ、店の食べもので つよくなろう。負けると お金が半分に！', 60, 440, CREAM, 16, 'left', null);
    label(B('jump') + '：もどる', SW - 40, 504, CREAM, 16, 'right');
  },
  draw_option() {
    box(ctx, 0, 0, SW, SH, '#28508c'); label('おんりょう', 40, 24, CREAM, 32); panel(200, 170, 560, 180);
    [['おんがく', 'bgm'], ['こうかおん', 'se']].forEach(([n, k], i) => { const y = 206 + i * 64; label(n, 240, y, this.menu === i ? GOLD : CREAM, 16, 'left', null); for (let j = 0; j < 10; j++) box(ctx, 370 + j * 32, y - 4, 24, 24, j < Sound.vol[k] ? (this.menu === i ? RED : '#8a6a70') : '#3a3458'); });
    label('左右：かえる　　' + Input.label(Input.lastDevice, 'jump') + '：もどる', SW / 2, 380, CREAM, 16, 'center');
  },
  draw_config() {
    box(ctx, 0, 0, SW, SH, '#1f6a58'); label('ボタンせってい', 40, 24, CREAM, 32); panel(120, 90, 720, 390); const c = this.cfg;
    if (!Input.hasPad()) { label('コントローラーが 見つかりません。', 480, 240, CREAM, 16, 'center', null); label('つないでから ボタンを押してください（Enter：もどる）', 480, 272, CREAM, 16, 'center', null); return; }
    if (!c) { label('せっていする コントローラーの ボタンを押してね', 480, 256, GOLD, 16, 'center', null); return; }
    label(c.d.name.slice(0, 50), 480, 108, '#9ad8c8', 16, 'center', null);
    CONFIGURABLE.forEach((a, i) => { const y = 146 + i * 38; if (i === c.i) box(ctx, 140, y - 8, 680, 32, RED); label(ACTION_LABEL[a], 180, y, CREAM, 16, 'left', null); label(i < c.i ? 'ボタン' + (c.map[a] + 1) : i === c.i ? 'ボタンを押してね' : '－', 500, y, i < c.i ? GOLD : CREAM, 16, 'left', null); });
  },
  draw_card() {
    const s = W.stage; this.backdrop(s.scene, 200 + this.t); this.blit(); const k = Math.min(1, this.t / 14); ctx.globalAlpha = .9; box(ctx, 0, 190, SW * k, 160, RED); ctx.globalAlpha = 1; box(ctx, SW * (1 - k), 186, SW, 6, GOLD); box(ctx, 0, 348, SW * k, 6, GOLD);
    if (this.t > 10) { label('第' + '一二三四'[this.stage] + '話', SW / 2, 210, CREAM, 32, 'center'); label(s.name, SW / 2, 262, '#fff', 64, 'center'); }
  },
  bar(x, y, w, h, v, c, back = '#4a2038') { box(ctx, x - 3, y - 3, w + 6, h + 6, INK); box(ctx, x - 1, y - 1, w + 2, h + 2, CREAM); box(ctx, x, y, w, h, back); const n = Math.round(w * clamp(v, 0, 1)); box(ctx, x, y, n, h, c); box(ctx, x, y, n, Math.ceil(h / 3), shade(c, .35)); },
  hud() {
    W.players.forEach((p, i) => {
      const x = i ? SW - 330 : 14; box(ctx, x, 12, 68, 68, INK); box(ctx, x + 3, 15, 62, 62, i ? '#7ac8a0' : '#f0a070'); ctx.drawImage(portrait(p.look, p.alive ? (p.lastHit > 130 ? 'ouch' : '') : 'ko'), 4, 5, 31, 31, x + 3, 15, 62, 62);
      label(p.name, x + 80, 10, CREAM); this.bar(x + 80, 34, 220, 14, p.hp / p.maxhp, p.hp / p.maxhp < .3 && W.time % 20 < 10 ? '#ffd84a' : '#e8483a'); this.bar(x + 80, 60, 150, 8, p.sp / 100, p.sp >= 35 ? '#48b8f8' : '#5a7a98', '#20304a');
      label(Math.ceil(p.hp) + '/' + p.maxhp, x + 300, 10, CREAM, 16, 'right'); if (p.combo > 2) label(p.combo + ' れんげき！', x + 80, 82, GOLD);
    });
    if (W.players.length < 2) label('2P：スタートで参加', SW - 16, 14, '#fff6e0aa', 16, 'right');
    label(this.money + ' 円', SW / 2, 14, GOLD, 32, 'center');
    const bs = W.fighters.filter(f => f.boss && (f.hp > 0 || f.t < 80));
    if (bs.length) { const w = 720 / bs.length - 20; bs.forEach((b, i) => { const x = 120 + i * (w + 20); label(b.name, x, 484, '#fff'); this.bar(x, 510, w, 14, b.hp / b.maxhp, '#c83ae0'); }); }
    else { const f = W.fighters.filter(f => !f.player && f.lastHit > 0).sort((a, b) => b.lastHit - a.lastHit)[0]; if (f) { label(f.name, 20, 484, '#fff'); this.bar(20, 510, 90 + Math.min(200, f.maxhp), 12, f.hp / f.maxhp, '#f0a030'); } }
    if (W.goT > 0 && W.goT % 40 < 26 && !this.dialog) label('すすめ！ ▶▶', SW - 30, 240, GOLD, 32, 'right');
  },
  draw_play() {
    W.draw(); this.blit(); if (!this.shop) W.drawOverlay(); this.hud();
    if (this.clearing > 30 && this.clearing < 170 && !this.dialog) label('ステージクリア！', SW / 2, 200, GOLD, 64, 'center');
    if (this.dialog) this.drawDialog(); if (this.shop) this.drawShop();
    if (this.pause) {
      ctx.globalAlpha = .55; box(ctx, 0, 0, SW, SH, INK); ctx.globalAlpha = 1; const L = this.pauseItems(), y = 170; label('ひとやすみ', SW / 2, 110, CREAM, 32, 'center'); panel(330, y, 300, L.length * 34 + 28);
      L.forEach((s, i) => { if (i === this.pause.i) box(ctx, 340, y + 11 + i * 34, 280, 32, RED); label(s, 480, y + 19 + i * 34, '#fff', 16, 'center', null); });
      const p = W.players[0]; label(`${p.name}　パンチ ${p.stats.punch}　キック ${p.stats.kick}　すばやさ ${p.stats.speed}`, SW / 2, y + L.length * 34 + 46, CREAM, 16, 'center');
      if (W.players.some(q => !q.dev.connected)) label('コントローラーが 外れました。つなぎなおして ボタンを押してね', SW / 2, 72, GOLD, 16, 'center');
    }
  },
  drawDialog() {
    const D = this.dialog, [who, s] = D.lines[D.i], left = who === 'kenta' || who === 'daigo', nm = { kenta: 'ケンタ', daigo: 'ダイゴ' }[who] || FOES[who].name;
    panel(60, 100, 840, 132); const px = left ? 74 : 774; box(ctx, px, 114, 112, 104, left ? '#e8804a' : '#7a4ab0'); ctx.drawImage(portrait(who, D.n < s.length && this.t % 16 < 8 ? 'shout' : ''), 2, 4, 37, 34, px, 114, 112, 104);
    const tx = left ? 208 : 86; label(nm, tx, 116, GOLD, 16, 'left', null); s.slice(0, Math.floor(D.n)).split('\n').forEach((l, i) => label(l, tx, 142 + i * 32, '#fff', 24, 'left', null));
    if (D.n >= s.length && this.t % 40 < 26) label('▼', left ? 870 : 750, 200, GOLD, 16, 'center', null);
  },
  drawShop() {
    const S = this.shop, L = S.s.goods; ctx.globalAlpha = .6; box(ctx, 0, 0, SW, SH, INK); ctx.globalAlpha = 1; panel(60, 60, 840, 430, '#5a2a24'); label(S.s.name, 90, 80, GOLD, 32); label('所持金 ' + this.money + ' 円', 870, 90, CREAM, 16, 'right', null);
    [...L, null].forEach((k, i) => { const g = k ? GOODS[k] : { n: '店を出る' }, y = 134 + i * 29, sold = g.move && this.save.moves[g.move]; if (i === S.i) box(ctx, 84, y - 6, 600, 28, RED); label(g.n, 104, y, sold ? '#a88878' : '#fff', 16, 'left', null); if (k) { label(sold ? '読了' : g.yen + '円', 410, y, sold ? '#a88878' : this.money >= g.yen ? GOLD : '#e8907a', 16, 'right', null); label(g.d, 436, y, CREAM, 16, 'left', null); } });
    this.hero('oldlady', S.msg.includes('まいど') ? 'win' : 'idle' + (Math.floor(this.t / 24) % 2), 790, 400, 5, -1); box(ctx, 700, 398, 180, 28, '#c88848');
    const p = S.p; label(`${p.name}  たいりょく ${Math.ceil(p.hp)}/${p.maxhp}  パンチ ${p.stats.punch}  キック ${p.stats.kick}  すばやさ ${p.stats.speed}`, 90, 460, CREAM, 16, 'left', null);
    label(S.msg, 480, 502, '#fff', 16, 'center'); label(Input.label(p.dev, 'jump') + '：買う　' + Input.label(p.dev, 'kick') + '：出る', 870, 460, GOLD, 16, 'right', null);
  },
  draw_over() {
    box(ctx, 0, 0, SW, SH, '#241a3a'); label('やられた…', SW / 2, 90, '#fff', 64, 'center'); this.hero('kenta', 'down', SW / 2 + 20, 330, 5);
    if (this.t < 60) return; ['もういちど いどむ', 'タイトルへ'].forEach((s, i) => { if (i === this.menu) box(ctx, 340, 370 + i * 38, 280, 34, RED); label(s, SW / 2, 379 + i * 38, '#fff', 16, 'center', null); }); label('お金が 半分になります（いま ' + this.money + ' 円）', SW / 2, 470, GOLD, 16, 'center');
  },
  draw_ending() {
    this.backdrop('school', 330); this.blit(); const b = Math.floor(this.t / 24) % 2;
    this.hero('daigo', b ? 'win' : 'idle0', 220, 470, 5); this.hero('kenta', b ? 'idle0' : 'win', 400, 480, 6); this.hero('reiji', b ? 'idle1' : 'idle0', 640, 470, 5, -1);
    ctx.drawImage(itemSprite('pan'), 480 - 64, 250 + Math.sin(this.t / 20) * 8 - 64, 160, 160);
    box(ctx, 0, 24, SW, 150, RED); label('おしまい', SW / 2, 40, GOLD, 64, 'center'); label('こうして やきそばパンは みんなの昼メシに もどったのだった。', SW / 2, 118, '#fff', 16, 'center'); label('あそんでくれて ありがとう！', SW / 2, 144, CREAM, 16, 'center');
    if (this.t > 240 && this.t % 50 < 34) label('スタートで タイトルへ', SW / 2, 506, CREAM, 16, 'center');
  },
};

function fit() {
  const w = innerWidth, h = innerHeight; let k = Math.min(w / SW, h / SH); const n = Math.floor(k * (devicePixelRatio || 1)) / (devicePixelRatio || 1); if (n >= 1 && n / k > .9) k = n; // ほぼ同じなら整数倍でくっきり
  cv.style.width = SW * k + 'px'; cv.style.height = SH * k + 'px';
}
function fullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); }
addEventListener('resize', fit); fit();
addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) fullscreen(); });
cv.addEventListener('dblclick', fullscreen);
addEventListener('visibilitychange', () => { if (document.hidden) { if (Game.mode === 'play' && !Game.pause && !Game.shop) Game.pause = { i: 0 }; Sound.ctx?.suspend(); } else Sound.ctx?.resume().catch(() => {}); });

Input.init(); Sound.init();
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  Input.poll(); acc = Math.min(acc + now - last, 100); last = now;
  while (acc >= 1000 / 60) { acc -= 1000 / 60; Game.step(); Input.consume(); }
  Game.draw();
}
Promise.all([document.fonts.load('16px DotJ', '放課後'), document.fonts.load('16px DotL', 'A')]).catch(() => {}).then(() => { Game.title(); requestAnimationFrame(frame); });
