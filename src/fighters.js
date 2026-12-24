// キャラクターの動き・攻撃・敵AI・物
const GRAV = 0.27;
const rnd = (a, b) => a + Math.random() * (b - a), pickOne = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// seq:[ポーズ,フレーム数], on:[当たり開始,終了], r:[前方の届く範囲], launch:[vx,vz]ふっとばし
const MOVES = {
  jab1: { seq: [['wind', 3], ['jab', 7], ['wind', 4]], on: [3, 8], r: [2, 28], dmg: 6, kb: 0.9, stun: 19, next: 'jab2', stat: 'punch' },
  jab2: { seq: [['wind', 3], ['jab2', 7], ['wind', 5]], on: [3, 8], r: [2, 30], dmg: 7, kb: 1.1, stun: 21, next: 'jab3', stat: 'punch', push: 1 },
  jab3: { seq: [['crouch', 5], ['upper', 13], ['idle0', 5]], on: [5, 12], r: [-2, 27], dmg: 11, launch: [2, 5], big: 1, stat: 'punch', push: 1.6 },
  kick1: { seq: [['wind', 5], ['kick', 9], ['wind', 5]], on: [5, 11], r: [4, 34], dmg: 9, kb: 1.6, stun: 22, next: 'kick2', stat: 'kick' },
  kick2: { seq: [['wind', 6], ['kick2', 11], ['wind', 7]], on: [6, 13], r: [2, 34], dmg: 12, launch: [4, 3.4], big: 1, stat: 'kick', push: 1.2 },
  low: { seq: [['wind', 4], ['low', 9], ['wind', 3]], on: [4, 9], r: [-4, 28], dmg: 7, kb: 1.5, stun: 10, low: 1, stat: 'kick' },
  dashP: { seq: [['tackle', 20], ['crouch', 10]], on: [2, 19], r: [0, 24], dmg: 12, launch: [3.4, 3.2], big: 1, vx: 3.6, stat: 'punch', range: 80 },
  dashK: { seq: [['jkick', 99]], on: [3, 60], r: [0, 28], dmg: 13, launch: [3.8, 3.4], big: 1, air: 1, vx: 3.6, vz: 3.1, stat: 'kick', range: 95 },
  jumpP: { seq: [['jpunch', 99]], on: [2, 60], r: [-4, 25], dmg: 8, kb: 1, stun: 24, air: 1, stat: 'punch' },
  jumpK: { seq: [['jkick', 99]], on: [3, 60], r: [-2, 28], dmg: 11, launch: [3, 3], big: 1, air: 1, stat: 'kick' },
  swing: { seq: [['swing0', 7], ['swing1', 9], ['wind', 5]], on: [7, 13], r: [2, 44], dmg: 15, launch: [3.2, 3.4], big: 1, stat: 'punch', push: 1 },
  barrage: { seq: [['wind', 5], ...Array.from({ length: 12 }, (_, i) => [i % 2 ? 'jab2' : 'jab', 4]), ['crouch', 4], ['upper', 14]], on: [5, 66], multi: 5, r: [0, 34], dmg: 4, kb: 0.4, stun: 14, last: [57, [4, 5], 14], sp: 35, stat: 'punch', range: 34, push: 0.7 },
  whirl: { seq: Array.from({ length: 12 }, (_, i) => [i % 2 ? 'spin1' : 'spin0', 4]), on: [2, 46], multi: 11, r: [-30, 30], dmg: 10, launch: [3, 4], big: 1, sp: 35, spin: 1, steer: 2.7, stat: 'kick', range: 110, hover: 6 },
  dive: { seq: [['tumble1', 4], ['tumble2', 4], ['tumble3', 4], ['dive', 99]], on: [12, 90], r: [-14, 22], dmg: 14, launch: [2.6, 4], big: 1, air: 1, sp: 40, stat: 'kick', shock: 52 },
  slam: { seq: [['hold0', 24], ['slam', 26]], shockAt: 24, shock: 58, on: [24, 27], r: [0, 26], dmg: 15, launch: [3, 4.5], big: 1, warn: 1, range: 46, stat: 'punch' },
  charge: { seq: [['crouch', 26], ['tackle', 40], ['crouch', 18]], on: [26, 65], r: [0, 26], dmg: 14, launch: [4, 3.6], big: 1, vx: 3.5, vxAt: 26, vxEnd: 65, warn: 1, range: 170, stat: 'punch' },
  step: { seq: [['guard', 14]], range: 200, step: 1 },
};
for (const k in MOVES) { MOVES[k].key = k; MOVES[k].len = MOVES[k].seq.reduce((a, s) => a + s[1], 0); }

let uid = 0;
class Fighter {
  constructor(o) {
    Object.assign(this, {
      id: ++uid, x: 0, y: 200, z: 0, vx: 0, vy: 0, vz: 0, dir: 1, state: 'idle', t: 0, hp: 100, maxhp: 100, spd: 1.35, pow: 1,
      stats: { punch: 0, kick: 0, speed: 0 }, sp: 0, stop: 0, inv: 0, hits: new Map(), hold: null, holder: null, flash: 0, chain: 0, chainT: 0, anim: 0, cmd: {}, armorHp: 0,
      combo: 0, comboT: 0, mode: 'wait', aiT: rnd(20, 70), seen: null, say: null, buf: null, bufT: 0, runT: 0,
    }, o);
    this.armorHp = this.armor || 0;
  }
  get free() { return this.state === 'idle' || this.state === 'walk'; }
  get alive() { return this.hp > 0 && this.state !== 'dead'; }
  get grounded() { return this.z <= 0; }
  set(s) { this.state = s; this.t = 0; }
  bubble(s, t = 90) { this.say = { s, t }; }
  start(name) {
    const m = MOVES[name]; this.move = m; this.set('attack'); this.hits.clear(); this.multiN = -1; this.connected = false;
    if (m.vz) { this.vz = m.vz; this.z = 0.1; }
    if (m.vx && !m.vxAt) this.vx = m.vx * this.dir; else if (!m.air) this.vx = (m.push || 0) * this.dir;
    if (m.sp && this.player) { this.sp -= m.sp; Sound.fx('special'); W.fx.push({ k: 'ring', x: this.x, y: this.y, z: this.z + 18, t: 0, c: '#ffe45a' }); this.bubble({ barrage: '百れつパンチ！', whirl: 'せんぷうキック！', dive: 'いんせきダイブ！' }[name], 50); } else Sound.fx('swing');
    if (name === 'dive') { this.vz = 2.4; this.vx *= 0.4; }
  }
  pose() {
    const a = this.anim, w4 = n => Math.floor(a / n) % 4;
    switch (this.state) {
      case 'walk': if (this.hold && !this.hold.weapon) return ['hold1', 'hold0', 'hold2', 'hold0'][w4(6)]; return (this.running ? 'run' : 'walk') + w4(this.running ? 4 : 6);
      case 'idle': if (this.hold && !this.hold.weapon) return 'hold0'; return this.victory ? 'win' : 'idle' + (Math.floor(a / 22) % 2);
      case 'attack': { let t = this.t; for (const [p, n] of this.move.seq) { if (t < n) return p; t -= n; } return this.move.seq.at(-1)[0]; }
      case 'tele': return this.nextMove?.warn ? 'crouch' : 'wind';
      case 'jump': return this.vz > 0 ? 'jump' : 'fall';
      case 'guard': return 'guard';
      case 'hurt': return this.t % 60 < 30 && this.id % 2 ? 'hurt' : 'hurt2';
      case 'air': return this.missile ? 'tumble' + (Math.floor(this.anim / 4) % 4) : 'fly';
      case 'down': case 'dead': case 'held': return 'down';
      case 'getup': return 'getup';
      case 'toss': return 'toss';
      case 'pick': return 'pick';
    }
    return 'idle0';
  }
  dropHold(vx = 0) {
    const h = this.hold; if (!h) return; this.hold = null; h.holder = null;
    if (h instanceof Fighter) { h.set('air'); h.vz = 1; h.vx = vx; } else { h.vz = 2; h.vx = vx; }
  }
  // 攻撃を受ける。戻り値: 'hit' | 'guard' | 'armor' | false
  hurt(from, h) {
    if (this.inv > 0 || this.state === 'dead' || this.state === 'held') return false;
    const dir = h.dir ?? (from.x <= this.x ? 1 : -1);
    if (this.state === 'guard' && dir !== this.dir && !h.unblock) {
      if (this.t < 9 && this.player) { // ジャストガード
        Sound.fx('just'); this.sp = Math.min(100, this.sp + 15); this.stop = 8; W.fx.push({ k: 'ring', x: this.x + this.dir * 8, y: this.y, z: 22, t: 0, c: '#9ae8ff' }); this.set('idle');
        if (from instanceof Fighter && !from.player && from.grounded) { from.dropHold(); from.set('hurt'); from.stun = from.boss ? 34 : 60; from.vx = -from.dir; from.stop = 10; }
        return 'guard';
      }
      Sound.fx('guard'); this.hp = Math.max(1, this.hp - h.dmg * 0.12); this.vx = dir * 1.8; this.stop = 4; W.spark(this.x - dir * 8, this.y, 22, '#9ae8ff'); return 'guard';
    }
    let dmg = h.dmg; if (this.state === 'down') dmg *= 0.6;
    this.hp -= dmg; this.flash = 5; this.sp = Math.min(100, this.sp + 3); this.lastHit = 160;
    W.spark(this.x - dir * 4, this.y, this.z + 22, h.big ? '#ffe45a' : '#fff', h.big); Sound.fx(h.big ? 'heavy' : 'hit');
    if (this.player) { Input.rumble(this.dev, h.big ? 0.9 : 0.4, 0.5, h.big ? 220 : 110); if (h.big) W.shake = 6; }
    if (this.state === 'tele') this.nextMove = null;
    this.stop = h.big ? 8 : 5;
    this.chain++; this.chainT = 50;
    if (this.armor && this.hp > 0 && this.state !== 'air' && this.state !== 'down') { // 大型/ボスは一定ダメージまでひるまない
      this.armorHp -= dmg;
      if (this.armorHp > 0 && (this.boss || this.state === 'attack')) return 'armor';
      if (this.armorHp <= 0) this.armorHp = this.armor;
    }
    this.dropHold(-dir);
    if (this.hp <= 0 || h.launch || this.state === 'air' || !this.grounded || this.chain >= 6) {
      const [lx, lz] = h.launch || [2.4, 3.6]; const w = this.big ? 0.75 : 1;
      this.set('air'); this.dir = -dir; this.vx = dir * lx * w; this.vz = lz * w; this.vy = 0; this.bounced = false; this.missile = null; this.juggled = (this.juggled || 0) + 1;
      if (this.juggled > 5) this.inv = 40;
      if (this.hp <= 0) { this.hp = 0; Sound.fx('ko'); this.stop = 12; if (!this.player) { W.slow = Math.max(W.slow, this.boss ? 50 : 0); } }
    } else if (this.state !== 'down') { this.set('hurt'); this.dir = -dir; this.stun = h.stun || 18; this.vx = dir * (h.kb || 1) * 1.4; }
    return 'hit';
  }
  step() {
    if (this.say && --this.say.t <= 0) this.say = null;
    if (this.flash > 0) this.flash--;
    if (this.lastHit > 0) this.lastHit--;
    if (this.stop > 0) { this.stop--; return; }
    if (this.inv > 0) this.inv--;
    if (this.chainT > 0 && --this.chainT === 0) this.chain = 0;
    if (this.comboT > 0 && --this.comboT === 0) this.combo = 0;
    this.t++; this.anim++;
    if (this.state === 'held') { const h = this.holder; if (!h || !h.alive) { this.holder = null; this.set('air'); } else { this.x = h.x; this.y = h.y + 0.1; this.z = h.z + (h.big ? 48 : 37); this.dir = h.dir; if (this.t > 200) { h.hold = null; this.holder = null; this.set('idle'); this.z = 0; this.inv = 30; h.hurt(this, { dmg: 3, launch: [2, 3] }); } } return; }
    if (this.player) this.control(); else think(this);
    this.physics();
    if (this.state === 'attack') this.doAttack();
  }
  control() {
    const d = this.dev, c = d.held; let mx = (c.right ? 1 : 0) - (c.left ? 1 : 0), my = (c.down ? 1 : 0) - (c.up ? 1 : 0);
    if (W.freeze) { mx = my = 0; }
    this.mx = mx; this.my = my;
    for (const a of ['punch', 'kick', 'jump', 'grab', 'special']) if (d.hit(a) && !W.freeze) { this.buf = a; this.bufT = 9; }
    if (this.bufT > 0) this.bufT--; else this.buf = null;
    // 2度押しダッシュ
    for (const [k, s] of [['left', -1], ['right', 1]]) if (d.hit(k)) { if (this.tapDir === s && W.time - this.tapT < 15) this.running = true; this.tapDir = s; this.tapT = W.time; }
    if (mx === 0 && my === 0) this.running = false;
    if (c.dash && mx) this.running = true;
    const take = a => { if (this.buf === a) { this.buf = null; return true; } return false; };
    if (this.free) {
      if (c.guard && !this.hold && !W.freeze) { this.set('guard'); this.vx = this.vy = 0; if (mx) this.dir = mx; return; }
      const carry = this.hold && !this.hold.weapon;
      const sp = this.spd * (1 + this.stats.speed * 0.06) * (carry ? 0.75 : this.running ? 1.95 : 1), n = mx && my ? 0.8 : 1;
      this.vx = mx * sp * n; this.vy = my * sp * 0.72 * n; if (mx) this.dir = mx;
      this.state = mx || my ? 'walk' : 'idle';
      if (take('special')) {
        const m = mx || my ? 'whirl' : 'barrage', use = this.moves[m] ? m : 'barrage';
        if (carry) return;
        if (this.sp >= MOVES[use].sp) this.start(use); else { Sound.fx('no'); this.bubble('気合が たりねえ！', 40); }
      } else if (take('jump')) { this.set('jump'); this.vz = 4.7; this.z = 0.1; Sound.fx('jump'); }
      else if (take('grab')) this.doGrab();
      else if (take('punch')) { if (carry) this.toss(); else if (this.hold) this.start('swing'); else this.start(this.running && mx ? 'dashP' : 'jab1'); this.running = false; }
      else if (take('kick')) {
        if (carry) this.toss();
        else if (this.running && mx) { this.start('dashK'); this.running = false; } else this.start(W.fighters.some(f => f.team !== this.team && f.state === 'down' && f.hp > 0 && this.near(f, 30, 11)) ? 'low' : 'kick1');
      }
    } else if (this.state === 'guard') {
      this.vx *= 0.8; if (!c.guard) this.set('idle');
    } else if (this.state === 'jump') {
      this.vx = clamp(this.vx + mx * 0.12, -3, 3);
      if (take('special')) { if (this.moves.dive && this.sp >= MOVES.dive.sp) { this.dropHold(); this.start('dive'); } else { Sound.fx('no'); this.bubble(this.moves.dive ? '気合が たりねえ！' : 'まだ おぼえてねえ！', 40); } }
      else if (this.hold && (take('punch') || take('kick') || take('grab'))) this.toss(true);
      else if (take('punch')) this.start('jumpP'); else if (take('kick')) this.start('jumpK');
    } else if (this.state === 'attack') {
      const m = this.move;
      if (m.steer) { this.vx = mx * m.steer || this.vx * 0.9; this.vy = my * 1.4; }
      if (m.next && this.t > m.on[1] - 1 && this.connected) {
        if (this.buf === 'punch' && m.stat === 'punch') { this.buf = null; if (mx) this.dir = mx; this.start(m.next); }
        else if (this.buf === 'kick') { this.buf = null; if (mx) this.dir = mx; this.start(m.key === 'kick1' || m.key === 'jab2' ? 'kick2' : 'kick1'); }
        else if (this.buf === 'special' && this.sp >= MOVES.barrage.sp) { this.buf = null; this.start(mx && this.moves.whirl ? 'whirl' : 'barrage'); }
        else if (this.buf === 'grab') { this.buf = null; this.set('idle'); this.doGrab(); }
      }
    }
  }
  near(o, dx, dy) { return Math.abs(o.x - this.x) < dx && Math.abs(o.y - this.y) < dy; }
  doGrab() {
    if (this.hold) return this.toss();
    let best = null, bd = 99;
    for (const f of W.fighters) if (f.team !== this.team && f.hp > 0 && !f.boss && f.inv <= 0 && ['hurt', 'down', 'guard'].includes(f.state) && !f.holder && this.near(f, 32, 14)) { const d = Math.abs(f.x - this.x); if (d < bd) { bd = d; best = f; } }
    if (!best) for (const o of W.objs) if (!o.holder && !o.thrown && !o.pickup && o.z < 6 && this.near(o, 26, 14)) { const d = Math.abs(o.x - this.x); if (d < bd) { bd = d; best = o; } }
    this.vx = this.vy = 0; this.set('pick');
    if (!best) return;
    Sound.fx('grab'); this.hold = best; best.holder = this;
    if (best instanceof Fighter) { best.dropHold(); best.set('held'); if (best.mode) best.mode = 'wait'; }
  }
  toss(air) {
    const h = this.hold; if (!h) return; this.hold = null; h.holder = null; Sound.fx('throw');
    if (!air) { this.vx = this.vy = 0; this.set('toss'); }
    const v = 4.6;
    if (h instanceof Fighter) { h.set('air'); h.missile = this; h.x = this.x + this.dir * 10; h.vx = this.dir * v; h.vz = 1.5; h.bounced = false; h.hits.clear(); h.dir = -this.dir; }
    else { h.thrown = this; h.hits = new Set(); h.x = this.x + this.dir * 8; h.y = this.y; h.z = this.z + (h.weapon ? 22 : 34); h.vx = this.dir * (v + 0.6); h.vz = 1.2; h.dir = this.dir; }
  }
  physics() {
    const st = this.state;
    if (st === 'attack') {
      const m = this.move;
      if (m.vxAt != null) this.vx = this.t >= m.vxAt && this.t < m.vxEnd ? m.vx * this.dir : 0;
      else if (!m.air && !m.vx && !m.steer) { this.vx *= 0.82; this.vy = 0; } else if (m.vx && !m.air && this.t > m.on[1]) this.vx *= 0.8;
      if (!m.steer) this.vy = 0;
      if (m.hover) { this.z = Math.min(m.hover, this.z + 1); this.vz = 0; }
      if (m.key === 'dive') { if (this.t < 12) this.vz = 1.6; else { this.vz = -7; this.vx = this.dir * 2.6; } }
    } else if (st === 'hurt' || st === 'guard') { this.vx *= 0.86; this.vy = 0; } else if (['pick', 'toss', 'tele', 'getup', 'down', 'dead'].includes(st)) { this.vx *= st === 'down' || st === 'dead' ? 0.88 : 0.6; this.vy = 0; }
    this.x += this.vx; this.y = clamp(this.y + this.vy, FLOOR_TOP, FLOOR_BOT);
    const lo = W.camX + 12, hi = W.camX + VW - 12;
    if (this.player || this.inside || st === 'air') { if (this.x < lo || this.x > hi) { if (st === 'air' && Math.abs(this.vx) > 2) { this.vx *= -0.4; W.shake = 3; Sound.fx('land'); if (this.missile) this.hp = Math.max(0, this.hp - 5); } this.x = clamp(this.x, lo, hi); } } else if (this.x > lo + 6 && this.x < hi - 6) this.inside = true;
    // 空中
    const flying = st === 'attack' && this.move.hover;
    if (!flying && (this.z > 0 || st === 'air' || st === 'jump')) {
      this.vz -= GRAV; this.z += this.vz;
      if (st === 'air' && this.missile) this.missileHit();
      if (this.z <= 0) { this.z = 0; this.land(); }
    }
    // 状態の終わり
    if (st === 'attack' && !this.move.air && this.t >= this.move.len) { if (this.move.hover) { this.vz = 0; this.set(this.z > 1 ? 'jump' : 'idle'); } else this.set('idle'); this.vx = 0; }
    if (st === 'hurt' && this.t >= this.stun) this.set('idle');
    if (st === 'pick' && this.t > 9) this.set('idle');
    if (st === 'toss' && this.t > 14) this.set('idle');
    if (st === 'down') {
      if (this.hp <= 0) { this.set('dead'); W.onKO(this); } else if (this.t > (this.player ? 26 : this.boss ? 30 : 60)) this.set('getup');
    }
    if (st === 'getup' && this.t > 16) { this.set('idle'); this.inv = this.player ? 50 : this.boss ? 45 : 14; this.chain = 0; this.juggled = 0; }
  }
  land() {
    const v = this.vz; this.vz = 0;
    if (this.state === 'air') {
      Sound.fx('land'); W.dust(this.x, this.y);
      if (this.missile) { const m = this.missile; this.missile = null; this.hp -= 12 * (1 + (m.stats?.punch || 0) * 0.08); this.hp = Math.max(0, this.hp); this.flash = 5; W.shake = 4; Sound.fx('heavy'); m.sp = Math.min(100, m.sp + 8); }
      if (!this.bounced && v < -2.6) { this.bounced = true; this.vz = 2; this.z = 0.1; this.vx *= 0.6; } else this.set('down');
    } else if (this.state === 'jump') { this.set('idle'); W.dust(this.x, this.y); } else if (this.state === 'attack' && this.move.air) { if (this.move.shock) W.shock(this, this.move); W.dust(this.x, this.y); this.set('pick'); this.vx = 0; }
  }
  missileHit() {
    const m = this.missile;
    for (const f of W.fighters) if (f !== this && f !== m && f.team !== m.team && f.hp > 0 && !this.hits.has(f.id) && Math.abs(f.x - this.x) < 20 && Math.abs(f.y - this.y) < 15 && Math.abs(f.z - this.z) < 38) {
      this.hits.set(f.id, 1); if (f.hurt(m, { dmg: 13, launch: [3, 3.6], big: 1, dir: Math.sign(this.vx) || 1, unblock: 1 }) === 'hit') m.addCombo?.();
    }
  }
  addCombo() { this.combo++; this.comboT = 80; this.sp = Math.min(100, this.sp + 4); }
  doAttack() {
    const m = this.move, t = this.t;
    if (m.step) { if (t === 6) { const tg = this.target; if (tg) { W.fx.push({ k: 'ghost', look: this.look, pose: 'guard', x: this.x, y: this.y, z: this.z, dir: this.dir, t: 0 }); this.x = clamp(tg.x - tg.dir * 34, W.camX + 16, W.camX + VW - 16); this.y = tg.y; this.dir = tg.x > this.x ? 1 : -1; W.dust(this.x, this.y); Sound.fx('jump'); this.mode = 'atk'; this.want = 'jab1'; } } return; }
    if (m.warn && t % 8 === 1 && t < m.on[0]) W.fx.push({ k: 'warn', f: this, t: 0 });
    if (m.shockAt === t) { W.shock(this, m); W.shake = 9; Sound.fx('crash'); }
    if (this.t < m.on[0] || t > m.on[1]) return;
    let n = 0, h = m; const last = m.last && t >= m.last[0];
    if (m.multi) { n = last ? 999 : Math.floor((t - m.on[0]) / m.multi); if (n !== this.multiN) { this.multiN = n; this.hits.clear(); if (m.key === 'barrage' || t > 6) Sound.fx('swing'); } }
    const pm = this.pow * (1 + (m.stat ? this.stats[m.stat] || 0 : 0) * 0.1);
    const hit = { dmg: (last ? m.last[2] : h.dmg) * pm, kb: h.kb, stun: h.stun, launch: last ? m.last[1] : h.launch, big: last || h.big };
    const reach = this.big ? 6 : 0;
    for (const f of W.fighters) {
      if (f === this || f.team === this.team || this.hits.has(f.id) || f.state === 'dead' || f.holder) continue;
      if (f.state === 'down' && !m.low) continue; if (f.hp <= 0) continue;
      const dx = (f.x - this.x) * this.dir; if (dx < m.r[0] - 8 || dx > m.r[1] + reach + (f.big ? 5 : 0)) continue;
      if (Math.abs(f.y - this.y) > 13 || Math.abs(f.z - this.z) > 34) continue;
      this.hits.set(f.id, 1);
      const res = f.hurt(this, { ...hit, dir: m.spin ? undefined : this.dir });
      if (res) {
        this.connected = true;
        if (res === 'hit' || res === 'armor') { this.stop = hit.big ? 6 : 4; if (this.player) { this.addCombo(); Input.rumble(this.dev, hit.big ? 0.5 : 0.1, 0.4, hit.big ? 120 : 50); if (hit.big) W.shake = Math.max(W.shake, 4); } }
        if (m.key === 'swing' && this.hold && --this.hold.hp <= 0) { const o = this.hold; this.hold = null; W.breakObj(o, true); }
      }
    }
    for (const o of W.objs) if (!o.weapon && !o.pickup && !o.holder && !o.thrown && !this.hits.has('o' + o.id)) {
      const dx = (o.x - this.x) * this.dir; if (dx < m.r[0] - 6 || dx > m.r[1] + 6 || Math.abs(o.y - this.y) > 12 || this.z > 30 || !this.player) continue;
      this.hits.set('o' + o.id, 1); o.shakeT = 10; Sound.fx('hit'); W.spark(o.x, o.y, 16, '#fff'); this.connected = true; if ((o.hp -= hit.dmg) <= 0) W.breakObj(o);
    }
  }
}

// ---- 物 ----
const WEAPONS = { bat: 1, pipe: 1, stone: 0 };
class Obj {
  constructor(kind, x, y, o = {}) {
    Object.assign(this, { id: ++uid, kind, x, y, z: 0, vx: 0, vy: 0, vz: 0, dir: 1, holder: null, thrown: null, weapon: !!WEAPONS[kind], small: kind in WEAPONS, hp: kind === 'pipe' ? 12 : kind === 'bat' ? 8 : 18, t: 0, hits: new Set() }, o);
  }
  step() {
    this.t++; if (this.shakeT > 0) this.shakeT--;
    if (this.holder) { const h = this.holder; this.x = h.x; this.y = h.y + 0.1; this.z = h.z; this.dir = h.dir; return; }
    if (this.z > 0 || this.vz) { this.vz -= GRAV; this.z += this.vz; }
    this.x += this.vx; this.y = clamp(this.y + this.vy, FLOOR_TOP, FLOOR_BOT);
    if (this.x < W.camX + 8 || this.x > W.camX + VW - 8) { if (this.thrown || (this.pickup && W.fighting)) { this.vx *= -0.4; this.x = clamp(this.x, W.camX + 8, W.camX + VW - 8); if (this.thrown && !this.small) return W.breakObj(this); } }
    if (this.thrown) for (const f of W.fighters) if (f.team !== this.thrown.team && f.hp > 0 && f.state !== 'down' && !f.holder && !this.hits.has(f.id) && Math.abs(f.x - this.x) < 20 && Math.abs(f.y - this.y) < 14 && f.z < this.z + 20 && this.z < f.z + 40) {
      this.hits.add(f.id); const t = this.thrown, r = f.hurt(t, { dmg: (this.small ? 11 : 18) * t.pow * (1 + (t.stats.punch || 0) * 0.06), launch: [3, 3.6], big: 1, dir: Math.sign(this.vx) || 1 });
      if (r === 'hit' || r === 'armor') t.addCombo(); if (r) { if (!this.small) return W.breakObj(this); this.vx *= -0.3; this.vz = 2; this.thrown = null; break; }
    }
    if (this.z <= 0 && this.vz <= 0) {
      this.z = 0; if (this.vz < -1.4) { this.vz *= -0.45; this.z = 0.01; if (this.thrown && !this.small) return W.breakObj(this); if (!this.pickup) Sound.fx('land'); } else this.vz = 0;
      this.vx *= 0.8; this.vy *= 0.8; if (Math.abs(this.vx) < 0.1) { this.vx = 0; this.thrown = null; }
    }
    if (this.pickup) {
      if (this.yen && !W.fighting && this.t > 40) { // 戦闘が終わったら お金は自動で集まる
        const p = W.players.find(q => q.alive); if (p) { this.x += (p.x - this.x) * 0.14; this.y += (p.y - this.y) * 0.14; }
      }
      if (this.t > 24) for (const p of W.players) if (p.alive && p.z < 24 && Math.abs(p.x - this.x) < 18 && Math.abs(p.y - this.y) < 13) {
        this.gone = true;
        if (this.yen) { Game.money += this.yen; Sound.fx('coin'); W.pop(this.x, this.y, 24, this.yen + '円', '#ffe45a'); } else { p.hp = Math.min(p.maxhp, p.hp + this.heal); Sound.fx('eat'); W.pop(p.x, p.y, 50, 'たいりょく +' + this.heal, '#8af08a'); }
        break;
      }
      if (this.t > 900 && !this.keep) this.gone = true;
    }
  }
}

// ---- 敵AI ----
function think(f) {
  if (W.freeze) { if (f.free) { f.vx = f.vy = 0; f.state = 'idle'; } return; }
  if (f.state === 'tele') { if (f.t >= (f.boss ? 9 : 14)) { const m = f.nextMove; if (m) f.start(m.key); else f.set('idle'); } return; }
  if (f.state === 'guard') { if (f.t > 28) f.set('idle'); return; }
  if (f.state === 'attack') {
    const m = f.move;
    if (m.steer && f.target) { f.vx += Math.sign(f.target.x - f.x) * 0.14; f.vx = clamp(f.vx, -2.2, 2.2); f.vy = Math.sign(f.target.y - f.y) * 0.8; }
    if (m.next && f.t === m.on[1] + 2 && f.connected && Math.random() < (f.boss ? 0.8 : 0.45)) f.start(m.next);
    if (f.t >= m.len - 1 || m.air) { if (!m.step) { f.mode = 'wait'; f.aiT = f.boss ? rnd(12, 55) : rnd(40, 130) * (1.35 - f.aggro); } }
    return;
  }
  if (f.state === 'hurt' || f.state === 'air' || f.state === 'down') { f.mode = 'wait'; f.aiT = Math.min(f.aiT, 30); return; }
  if (!f.free) return;
  const ps = W.players.filter(p => p.alive);
  if (!ps.length) { f.vx = f.vy = 0; f.state = 'idle'; f.victory = true; return; }
  f.victory = false;
  const tg = f.target = ps.reduce((a, b) => Math.hypot(b.x - f.x, b.y - f.y) < Math.hypot(a.x - f.x, a.y - f.y) ? b : a);
  const dx = tg.x - f.x, dy = tg.y - f.y, ax = Math.abs(dx), side = dx > 0 ? -1 : 1; f.dir = -side;
  // ガード判断(相手の1アクションにつき1回だけ)
  if (f.guard && !f.hold && tg.state === 'attack' && tg.t <= 3 && f.seen !== tg.anim - tg.t) { f.seen = tg.anim - tg.t; if (ax < 50 && Math.abs(dy) < 16 && Math.random() < f.guard) { f.set('guard'); f.vx = f.vy = 0; return; } }
  let gx, gy, near = false; f.aiT--;
  // 武器をひろう
  if (f.arms && !f.hold) { const w = W.objs.find(o => o.small && !o.holder && !o.thrown && Math.hypot(o.x - f.x, o.y - f.y) < 130); if (w) { if (f.near(w, 14, 8)) { f.doGrab(); return; } gx = w.x; gy = w.y; near = true; } }
  if (!near) {
    if (f.mode === 'wait') {
      const r = f.boss ? 80 : 62 + (f.id % 4) * 20; gx = tg.x + side * r; gy = tg.y + Math.sin(f.anim / 70 + f.id * 2) * 34;
      if (gx < W.camX + 14 || gx > W.camX + VW - 14) gx = tg.x - side * r;
      if (f.aiT <= 0) {
        const busy = W.fighters.filter(o => !o.player && o.mode === 'atk' && o.alive).length;
        if (busy < 1 + Math.min(1, Game.stage) + (W.players.length > 1 ? 1 : 0) || f.boss) { f.mode = 'atk'; f.want = pickOne(f.moves); f.aiT = 170; } else f.aiT = 20;
      }
    } else {
      if (f.aiT <= 0) { f.mode = 'wait'; f.aiT = 40; }
      const m = f.hold ? (f.hold.weapon ? MOVES.swing : null) : MOVES[f.want] || MOVES.jab1, reach = m ? m.range || m.r[1] - 5 : 120;
      gx = tg.x + side * reach * 0.8; gy = tg.y;
      if (ax < reach && Math.abs(dy) < (m && m.step ? 90 : 9) && f.inside !== false && (f.inside || f.boss)) {
        f.vx = f.vy = 0;
        if (f.hold && !f.hold.weapon) { f.toss(); f.mode = 'wait'; f.aiT = 60; return; }
        f.nextMove = m; f.set('tele'); return;
      }
    }
  }
  const ex = gx - f.x, ey = gy - f.y, sp = f.spd * (f.mode === 'atk' ? 1.15 : 0.8);
  let vx = Math.abs(ex) > 4 ? Math.sign(ex) * sp : 0, vy = Math.abs(ey) > 3 ? Math.sign(ey) * sp * 0.7 : 0;
  // 味方と重ならないように
  for (const o of W.fighters) if (o !== f && !o.player && o.alive && Math.abs(o.x - f.x) < 18 && Math.abs(o.y - f.y) < 9) { vy += (f.y > o.y || (f.y === o.y && f.id > o.id) ? 1 : -1) * 0.5; }
  f.vx = vx; f.vy = vy; f.state = vx || vy ? 'walk' : 'idle';
}
