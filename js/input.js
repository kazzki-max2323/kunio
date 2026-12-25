// 入力：コントローラーが主役。キーボードとタッチも使える
'use strict';
const Input = {
  x: 0, y: 0, camX: 0, jump: false, dash: false, act: false, start: false, ok: false, back: false, nav: null,
  pad: null, brand: 'xbox', source: 'pad', keys: {}, touch: { x: 0, y: 0, jump: false, dash: false, act: false, cam: 0 }, prev: {}, navT: 0,
  names: {
    nintendo: { jump: ['B', 'A'], dash: ['Y', 'X'], act: ['L', 'R'], start: ['＋'], ok: 'B' },
    ps: { jump: ['×', '○'], dash: ['□', '△'], act: ['L1', 'R1'], start: ['OPTIONS'], ok: '×' },
    xbox: { jump: ['A', 'B'], dash: ['X', 'Y'], act: ['LB', 'RB'], start: ['MENU'], ok: 'A' },
    key: { jump: ['スペース'], dash: ['Shift'], act: ['J'], start: ['P'], ok: 'Enter' }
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
      b.addEventListener('pointerdown', e => { e.preventDefault(); T[b.dataset.k] = true; b.setPointerCapture(e.pointerId); });
      for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => T[b.dataset.k] = false);
    });
    const cv = document.getElementById('view'); let cid = null, cx = 0;
    cv.addEventListener('pointerdown', e => { cid = e.pointerId; cx = e.clientX; cv.setPointerCapture(cid); window.focus(); });
    cv.addEventListener('pointermove', e => { if (e.pointerId === cid) { T.cam += (e.clientX - cx) * .006; cx = e.clientX; } });
    for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => cid = null);
  },
  use(s) { if (this.source !== s) { this.source = s; this.onChange(); } },
  label(k) { return (this.source === 'key' ? this.names.key : this.names[this.brand])[k]; },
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
    x += b(15) - b(14) + !!(k.KeyD || k.ArrowRight) - !!(k.KeyA || k.ArrowLeft) + T.x;
    y += b(13) - b(12) + !!(k.KeyS || k.ArrowDown) - !!(k.KeyW || k.ArrowUp) + T.y;
    l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.x = x; this.y = y;
    const cx = p && p.mapping === 'standard' ? ax(2) : 0;
    this.camX = (Math.abs(cx) > .2 ? cx * 2.4 * dt : 0) + ((k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0)) * 2 * dt - T.cam; T.cam = 0;
    const now = {
      jump: b(0) || b(1) || !!k.Space || T.jump, dash: b(2) || b(3) || !!(k.ShiftLeft || k.ShiftRight) || T.dash,
      act: b(4) || b(5) || b(6) || b(7) || !!(k.KeyJ || k.KeyK) || T.act, start: b(9) || !!(k.KeyP || k.Escape), reset: b(11) || !!k.KeyC,
      // メニュー決定はパッドだけ。Enterやスペースはボタン本来の動きにまかせる
      ok: b(0) || b(1)
    };
    this.jump = now.jump; this.dash = now.dash;
    const old = this.hit || {}; this.hit = {}; for (const n in now) this.hit[n] = now[n] && !this.prev[n]; this.prev = now;
    // 物理計算が1回も進まないフレームや一瞬の停止中に押されても、入力を取りこぼさない
    if (GAME.mode === 'play') for (const n of ['jump', 'act']) this.hit[n] = this.hit[n] || !!old[n];
    let d = null; if (Math.max(Math.abs(x), Math.abs(y)) > .55) d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    this.nav = null; this.navT -= dt; if (d !== this.navD || (d && this.navT <= 0)) { this.nav = d; this.navT = d === this.navD ? .16 : .38; } this.navD = d;
  }
};
