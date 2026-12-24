// 入力: ゲームパッド(何台でも) + キーボード。デバイスごとに「アクション」へ変換する。
const ACTIONS = ['up', 'down', 'left', 'right', 'punch', 'kick', 'jump', 'grab', 'guard', 'special', 'dash', 'start'];
const ACTION_LABEL = { punch: 'パンチ', kick: 'キック', jump: 'ジャンプ', grab: 'つかむ・ひろう', guard: 'ガード', special: 'ひっさつ', dash: 'ダッシュ', start: 'スタート' };
const CONFIGURABLE = ['punch', 'kick', 'jump', 'grab', 'guard', 'special', 'dash', 'start'];
const DEFAULT_PAD = { jump: 0, kick: 1, punch: 2, grab: 3, guard: 4, special: 5, dash: 7, start: 9 };
const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  KeyJ: 'punch', KeyK: 'kick', Space: 'jump', KeyL: 'grab', KeyU: 'guard', KeyI: 'special', ShiftLeft: 'dash', Enter: 'start',
};

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('bancho.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('bancho.' + k, JSON.stringify(v)); } catch { /* 保存できない環境でも遊べる */ } },
};

class Device {
  constructor(id, name) {
    this.id = id; this.name = name; this.connected = true;
    this.held = {}; this.edge = {}; this.raw = []; this.rawEdge = null;
  }
  feed(now) {
    for (const a of ACTIONS) {
      if (now[a] && !this.held[a]) this.edge[a] = true;
      this.held[a] = !!now[a];
    }
  }
  hit(a) { return !!this.edge[a]; }
}

const Input = {
  devices: new Map(), keys: {}, lastDevice: null,
  init() {
    const kb = new Device('kb', 'キーボード');
    this.devices.set('kb', kb);
    addEventListener('keydown', e => {
      if (KEYMAP[e.code]) { this.keys[e.code] = true; e.preventDefault(); }
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
  },
  mapFor(pad) { return { ...DEFAULT_PAD, ...store.get('pad.' + pad.id, {}) }; },
  setMap(name, map) { store.set('pad.' + name, map); for (const d of this.devices.values()) d.map = null; },
  poll() {
    const k = {};
    for (const c in this.keys) if (this.keys[c] && KEYMAP[c]) k[KEYMAP[c]] = true;
    this.devices.get('kb').feed(k);
    let pads = [];
    try { pads = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { /* 権限なし */ }
    const seen = new Set(['kb']);
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const id = 'pad' + p.index;
      seen.add(id);
      let d = this.devices.get(id);
      if (!d || d.name !== p.id) { d = new Device(id, p.id); this.devices.set(id, d); }
      d.connected = true; d.pad = p; d.standard = p.mapping === 'standard';
      const m = d.map || (d.map = this.mapFor(p));
      const on = i => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
      const raw = p.buttons.map((_, i) => on(i));
      raw.forEach((v, i) => { if (v && !d.raw[i]) d.rawEdge = i; });
      d.raw = raw;
      const now = {};
      for (const a of CONFIGURABLE) now[a] = on(m[a]);
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0, dz = 0.42;
      now.left = ax < -dz; now.right = ax > dz; now.up = ay < -dz; now.down = ay > dz;
      if (d.standard) {
        now.up ||= on(12); now.down ||= on(13); now.left ||= on(14); now.right ||= on(15);
      } else if (p.axes.length > 9 && Math.abs(p.axes[9]) <= 1.01 && p.axes[9] !== 0) {
        // 非標準パッドの十字キーは axes[9] に8方向で入ることが多い
        const h = Math.round((p.axes[9] + 1) * 3.5);
        now.up ||= h === 7 || h === 0 || h === 1; now.right ||= h >= 1 && h <= 3;
        now.down ||= h >= 3 && h <= 5; now.left ||= h >= 5 && h <= 7;
      }
      d.feed(now);
    }
    for (const [id, d] of this.devices) if (!seen.has(id) && d.connected) { d.connected = false; d.held = {}; d.edge = {}; }
  },
  // シミュレーション1ステップごとに呼ぶ(高リフレッシュ画面でも押下を取りこぼさない)
  consume() { for (const d of this.devices.values()) { d.edge = {}; d.rawEdge = null; } },
  // どれかのデバイスで押された? -> デバイスを返す
  any(...acts) {
    for (const d of this.devices.values()) for (const a of acts) if (d.hit(a)) { this.lastDevice = d; return d; }
    return null;
  },
  hasPad() { for (const d of this.devices.values()) if (d.pad && d.connected) return true; return false; },
  rumble(d, strong, weak, ms) {
    if (!d || !d.pad || !d.connected) return;
    try { d.pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch { /* 非対応 */ }
  },
  // 表示用のボタン名
  label(d, a) {
    if (!d || !d.pad) return { punch: 'J', kick: 'K', jump: 'Space', grab: 'L', guard: 'U', special: 'I', dash: 'Shift', start: 'Enter' }[a];
    const i = (d.map || DEFAULT_PAD)[a];
    if (!d.standard) return 'ボタン' + (i + 1);
    const ps = /054c|playstation|dualshock|dualsense|wireless controller/i.test(d.name);
    const nin = /057e|nintendo|pro controller|joy-con/i.test(d.name);
    const L = ps ? ['×', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'SHARE', 'OPTIONS', 'L3', 'R3']
      : nin ? ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '-', '+', 'L3', 'R3']
        : ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'L3', 'R3'];
    return L[i] ?? 'ボタン' + (i + 1);
  },
};
