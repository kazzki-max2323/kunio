// 入力：コントローラーが主役。キーボードとタッチも使える
'use strict';
const Input = {
  x: 0, y: 0, camX: 0, camY: 0, jump: false, dash: false, act: false, start: false, ok: false, back: false, nav: null,
  pad: null, brand: 'xbox', source: 'pad', keys: {}, touch: { x: 0, y: 0, jump: false, dash: false, act: false, cam: 0, camV: 0 }, prev: {}, taps: {}, navT: 0,
  // どのボタンが何の操作か。ゲームごとに Input.cfg を差しかえる（pad は標準配置のボタン番号）
  cfg: {
    jump: { pad: [0, 1], keys: ['Space'], key: 'スペース' }, dash: { pad: [2, 3], keys: ['ShiftLeft', 'ShiftRight'], key: 'Shift' },
    act: { pad: [4, 5, 6, 7], keys: ['KeyJ', 'KeyK'], key: 'J' }, start: { pad: [9], keys: ['KeyP', 'Escape'], key: 'P' }, reset: { pad: [11], keys: ['KeyC'], key: 'C' },
    ok: { pad: [0, 1], keys: [], key: 'Enter' } // メニュー決定はパッドだけ。Enterやスペースはボタン本来の動きにまかせる
  },
  camKeys: ['KeyQ', 'KeyE'], arrowsMove: true, sticky: ['jump', 'act'],
  names: {
    nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '＋', 'L3', 'R3'],
    ps: ['×', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'SHARE', 'OPTIONS', 'L3', 'R3'],
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L3', 'R3']
  },
  setup(onChange) {
    this.onChange = onChange;
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (GAME.mode === 'play' && /^(Arrow|Space)/.test(e.code)) e.preventDefault();
      this.keys[e.code] = true; this.use('key'); Sound.init();
    });
    addEventListener('keyup', e => this.keys[e.code] = false);
    addEventListener('blur', () => { this.keys = {}; });
    addEventListener('pointerdown', e => { Sound.init(); if (e.pointerType === 'touch') this.use('touch'); }, true);
    addEventListener('gamepadconnected', () => this.use('pad'));
    addEventListener('gamepaddisconnected', () => { this.pad = null; GAME.padLost(); this.onChange(); });
    const stick = document.getElementById('stick'), nub = stick.firstElementChild, T = this.touch; let sid = null;
    const mv = e => {
      const r = stick.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .75), y = (e.clientY - r.top - R) / (R * .75);
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } T.x = x; T.y = y; nub.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`;
    };
    const up = e => { if (e.pointerId === sid) { sid = null; T.x = T.y = 0; nub.style.transform = ''; } };
    stick.addEventListener('pointerdown', e => { sid = e.pointerId; stick.setPointerCapture(sid); mv(e); });
    stick.addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e); });
    stick.addEventListener('pointerup', up); stick.addEventListener('pointercancel', up);
    document.querySelectorAll('#touch button').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); T[b.dataset.k] = this.taps[b.dataset.k] = true; b.setPointerCapture(e.pointerId); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => T[b.dataset.k] = false);
    });
    const cv = document.getElementById('view'); let cid = null, cx = 0, cy = 0;
    cv.addEventListener('pointerdown', e => { cid = e.pointerId; cx = e.clientX; cy = e.clientY; cv.setPointerCapture(cid); window.focus(); });
    cv.addEventListener('pointermove', e => { if (e.pointerId === cid) { T.cam += (e.clientX - cx) * .006; T.camV += (e.clientY - cy) * .005; cx = e.clientX; cy = e.clientY; } });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => cid = null);
  },
  use(s) { if (this.source !== s) { this.source = s; this.onChange(); } },
  label(k) { const c = this.cfg[k]; return this.source === 'key' ? [c.key] : c.pad.slice(0, 2).map(i => this.names[this.brand][i]); },
  readPad() {
    let list = []; try { list = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch (e) { if (!this.blocked) { this.blocked = true; this.onChange(); } }
    list = list.filter(p => p && p.connected); if (!list.length) { this.pad = null; return null; }
    // 複数つながっている時は、最後にさわったものを使う
    const busy = p => p.buttons.some(b => b.pressed) || (p.mapping === 'standard' && p.axes.slice(0, 4).some(a => Math.abs(a) > .5));
    const p = list.find(busy) || list.find(q => this.pad && q.index === this.pad.index) || list[0];
    if (!this.pad || this.pad.id !== p.id) {
      this.brand = /nintendo|joy-?con|pro controller|057e/i.test(p.id) ? 'nintendo' : /sony|dualsense|dualshock|playstation|054c|wireless controller/i.test(p.id) ? 'ps' : 'xbox';
      this.pad = p; this.onChange();
    }
    this.pad = p; if (busy(p)) this.use('pad'); return p;
  },
  rumble(ms, s) {
    if (this.source !== 'pad' || !this.pad) return;
    try { const r = this.pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * .7 }); r?.catch?.(() => { }); } catch (e) { }
  },
  poll(dt) {
    const p = this.readPad(), k = this.keys, T = this.touch, b = i => !!(p && p.buttons[i] && p.buttons[i].pressed);
    const ax = i => (p && p.axes[i]) || 0;
    let x = ax(0), y = ax(1), l = Math.hypot(x, y);
    if (l < .2) x = y = 0; else { const s = Math.min(1, (l - .2) / .7) / l; x *= s; y *= s; }
    const m = this.arrowsMove;
    x += b(15) - b(14) + !!(k.KeyD || m && k.ArrowRight) - !!(k.KeyA || m && k.ArrowLeft) + T.x;
    y += b(13) - b(12) + !!(k.KeyS || m && k.ArrowDown) - !!(k.KeyW || m && k.ArrowUp) + T.y;
    l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.x = x; this.y = y;
    const std = p && p.mapping === 'standard', cx = std ? ax(2) : 0, cy = std ? ax(3) : 0;
    // 右に倒すと右を向く
    this.camX = (Math.abs(cx) > .2 ? -cx * 2.4 * dt : 0) - ((k[this.camKeys[1]] ? 1 : 0) - (k[this.camKeys[0]] ? 1 : 0)) * 2 * dt - T.cam;
    this.camY = (Math.abs(cy) > .2 ? cy * 1.7 * dt : 0) + (m ? 0 : ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * 1.4 * dt) + T.camV; T.cam = T.camV = 0;
    const now = {}; for (const n in this.cfg) { const c = this.cfg[n]; now[n] = c.pad.some(b) || c.keys.some(q => k[q]) || !!T[n] || !!this.taps[n]; this[n] = now[n]; }
    this.taps = {}; // 1フレームより短いタップも1回は拾う
    const old = this.hit || {}; this.hit = {}; for (const n in now) this.hit[n] = now[n] && !this.prev[n]; this.prev = now;
    // 物理計算が1回も進まないフレームや一瞬の停止中に押されても、入力を取りこぼさない
    if (GAME.mode === 'play') for (const n of this.sticky) this.hit[n] = this.hit[n] || !!old[n];
    let d = null; if (Math.max(Math.abs(x), Math.abs(y)) > .55) d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    this.nav = null; this.navT -= dt; if (d !== this.navD || (d && this.navT <= 0)) { this.nav = d; this.navT = d === this.navD ? .16 : .38; } this.navD = d;
  }
};
