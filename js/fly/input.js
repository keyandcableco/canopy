// Canopy — js/fly/input.js: radios (the Jumper T16 and the DJI FPV Remote Controller 2 over USB), gamepads (the 8BitDo SN30 Pro) and the keyboard, all read into the
// same four sticks. From Sky Sticks (js/input.js there): the same reading, without the calibration page and without new objects every frame.
//
// poll() once a frame, then read(dev, dt) gives { roll, pitch, yaw: -1..1 (right, forward, right), thr: 0..1, sprung, hit: {...}, down: {...}, any }: always the same object for a device.
//
// A radio sends channels, not sticks: its own Mode setting has already decided which stick is which, so the sim maps channels
// (AETR, TAER or RETA, chosen in the pause menu). A gamepad sends sticks, so there the Mode decides. Mode 3 (Greg's): left stick = pitch and roll, right stick = throttle and yaw.
//
// fire, missile: the two triggers of a fight. Actions: go (pick), back (menu, pause), reset (start again), view (next camera), mode (next flight mode), hide (the display)
import { load, save } from './store.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// which function each stick axis carries: [left x, left y, right x, right y]
export const STICKS = { 1: ['yaw', 'pitch', 'roll', 'thr'], 2: ['yaw', 'thr', 'roll', 'pitch'], 3: ['roll', 'pitch', 'yaw', 'thr'], 4: ['roll', 'thr', 'yaw', 'pitch'] };
export const FNS = ['roll', 'pitch', 'yaw', 'thr'], ACTIONS = ['go', 'back', 'reset', 'view', 'mode', 'arm', 'fire', 'missile'];

// The 8BitDo SN30 Pro in its own (D-input) mode on Linux: standard button -> its own button, or ['hat', axis from the end, sign]
const SN30 = { 0: 1, 1: 0, 2: 4, 3: 3, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11, 10: 13, 11: 14, 12: ['hat', -1, -1], 13: ['hat', -1, 1], 14: ['hat', -2, -1], 15: ['hat', -2, 1], 16: 2 };
const LAYOUTS = { '2dc8:6101': SN30, '2dc8:6001': SN30 };
const PADBTN = { fire: [7, 5], missile: [6, 4], go: [0], cancel: [1], back: [9], reset: [3], view: [2], mode: [8], left: [14], right: [15], up: [12], down: [13] };

export const vidpid = g => { const m = String(g.id).match(/Vendor:\s*([0-9a-f]{4})\s+Product:\s*([0-9a-f]{4})/i) || String(g.id).match(/^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i); return m ? (m[1].padStart(4, '0') + ':' + m[2].padStart(4, '0')).toLowerCase() : ''; };
const isDJI = g => ['2ca3:1020', '2ca3:1021'].includes(vidpid(g));
export const isRadio = g => isDJI(g) || /opentx|edgetx|jumper|radiomaster|taranis|frsky|t16|tx16|flysky|spektrum|horus|boxer|zorro|betafpv|literadio/i.test(g.id) || ['1209:4f54', '0483:5710', '0483:572b'].includes(vidpid(g));

// ---------- keyboard ----------
const keys = {}, keyHit = {}; let keyAny = false;
if (typeof addEventListener === 'function') {
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return; if (!keys[e.code]) { keyHit[e.code] = true; if (!/^(Shift|F\d)/.test(e.code)) keyAny = true; } keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
}
const KEYHIT = { fire: ['Space'], missile: ['KeyE', 'KeyF', 'ShiftRight'], go: ['Enter', 'Space'], back: ['Escape'], reset: ['KeyR'], view: ['KeyV'], mode: ['KeyM'], hide: ['KeyH'], lock: ['KeyL'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'] };
const kb = { roll: 0, pitch: 0, yaw: 0, thr: 0 }, FLY = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

// ---------- radios ----------
// axes: { roll: { i, lo, mid, hi }, ... }  lo = the value at -1 (left, back, throttle down), hi = at +1
// sw: { action: { a: axis, lo, hi } | { b: button } }. A three-way switch on view or mode picks by where it is set: { a, at: [the axis' three values], pos: [what each one picks] }
export const ORDERS = { AETR: ['roll', 'pitch', 'thr', 'yaw'], TAER: ['thr', 'roll', 'pitch', 'yaw'], RETA: ['yaw', 'pitch', 'thr', 'roll'] };      // which channel is what, by the radio's channel order
const radioProfile = order => { const axes = {}; ORDERS[order].forEach((f, i) => { axes[f] = { i, lo: -1, mid: 0, hi: 1 }; }); return { axes, sw: {}, order }; };
// DJI FPV Remote Controller 2 ("DJI C5"): Chrome knows it and hands it over as a standard gamepad, up = -1. The C2 switch is axis 6: up +1, middle 0, down -1; it picks the camera.
// C1 (button 8) starts again. serve.py makes its sticks reach the full range
const djiProfile = g => { const a = (i, s = 1) => ({ i, lo: -s, mid: 0, hi: s }); return g.mapping === 'standard' ? { axes: { yaw: a(0), thr: a(1, -1), roll: a(2), pitch: a(3, -1) }, sw: { view: { a: 6, at: [1, 0, -1], pos: ['chase', 'fpv', 'fpv'] }, reset: { b: 8 }, missile: { b: 8 } }, order: null } : { ...radioProfile('AETR'), order: null }; };
const profileFor = g => isDJI(g) ? djiProfile(g) : radioProfile(load('order:' + vidpid(g)) || 'AETR');

// on one's own computer (serve.py, the tests) or on the web page
const HOME = typeof location === 'undefined' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

export const Input = {
  mode: load('stickMode') || (HOME ? 3 : 2),  // Greg flies Mode 3, most others Mode 2
  expoPad: 0.25, _pads: [], _st: {},
  setMode(m) { this.mode = m; save('stickMode', m); },
  poll() { const l = this._pads; l.length = 0; if (typeof navigator === 'undefined' || !navigator.getGamepads) return l; let p; try { p = navigator.getGamepads(); } catch { return l; } for (let i = 0; i < p.length; i++) { const g = p[i]; if (g && g.connected !== false && g.axes && g.axes.length >= 3) l.push(g); } return l; },
  // the state kept for a pad, by its place
  _of(g) { const s = this._st[g.index]; if (s && s.id === g.id) return s; const radio = isRadio(g); return this._st[g.index] = { id: g.id, key: 'pad' + g.index, g, radio, dji: isDJI(g), name: niceName(g), prof: radio ? profileFor(g) : null, lay: g.mapping === 'standard' ? null : LAYOUTS[vidpid(g)], was: {}, anyWas: true, ready: false, seen: {}, nx: 0, ny: 0, rep: 0, pk: 0, lift: null, base: [...g.axes], out: blank() }; },
  // every device: fn(key, kind, name)
  each(fn) { for (const g of this._pads) { const s = this._of(g); fn(s.key, s.radio ? 'radio' : 'pad', s.name); } fn('keys', 'keys', 'Keyboard'); },
  // the radio's channel order, for the menu: null when there is no radio that has one
  get order() { for (const g of this._pads) { const s = this._of(g); if (s.radio && s.prof.order) return s.prof.order; } return null; },
  set order(o) { for (const g of this._pads) { const s = this._of(g); if (s.radio && s.prof.order) { save('order:' + vidpid(g), o); s.prof = radioProfile(o); s.ready = false; } } },

  // does this radio have a switch or button for it
  has(key, act) { for (const p of this._pads) if ('pad' + p.index === key) { const s = this._of(p).prof; return !s || !!s.sw[act]; } return true; },
  // Call once a frame per device in play
  read(key, dt) {
    if (key === 'keys') return this._keys(KB, dt); let g = null; for (const p of this._pads) if ('pad' + p.index === key) g = p; if (!g) { const o = GONE; o.live = false; return o; }
    const st = this._of(g), out = st.out; out.live = true; out.any = false; out.dial = 0; out.nav = 0; out.navPick = out.navBack = false; out.gate = 'ready';
    if (st.radio) {
      const p = st.prof; out.kind = 'radio'; out.sprung = false; for (const f of FNS) out[f] = axisOf(g, p.axes[f]);
      // Chrome shows a parked stick as exactly 0 until it has once been through the middle: a throttle lying at the bottom reads as half.
      // So nothing flies until the throttle has really been seen at the bottom. See ~/sky-sticks/docs/research/t16-joystick.md
      const raw = g.axes[p.axes.thr.i], t = out.thr; if (!st.ready) { out.gate = raw === 0 || raw === undefined ? 'wake' : 'low'; if (raw !== 0 && t <= -0.9) { st.ready = true; out.gate = 'ready'; } }
      if (st.lift === null || t < st.lift) st.lift = t; if (t - st.lift > 0.45) { out.any = true; st.lift = t; }      // the throttle raised: counts as "any button"
      out.thr = st.ready ? clamp((t + 1) / 2, 0, 1) : 0; this._nav(out, st, dt, out.roll, out.pitch, out.yaw);
      if (st.dji && g.mapping === 'standard') { const v = +g.axes[4] || 0; out.dial = Math.abs(v) < 0.12 ? 0 : clamp((v - Math.sign(v) * 0.12) / 0.88, -1, 1); }      // the scroll wheel: springs back to the middle
      for (const a of ACTIONS) { const s = p.sw[a]; if (s && s.pos) { const i = place(s, g, st.seen); if (i >= 0) out.picks[a] = s.pos[i]; continue; } out.down[a] = !!s && (s.b !== undefined ? !!(g.buttons[s.b] && g.buttons[s.b].pressed) : Math.abs((g.axes[s.a] || 0) - s.hi) < Math.abs((g.axes[s.a] || 0) - s.lo) - 0.05); }
    } else {
      out.kind = 'pad'; const e = this.expoPad, fn = STICKS[this.mode]; stick(g.axes[0], g.axes[1], 0); stick(g.axes[2], g.axes[3], 2); V4[1] = -V4[1]; V4[3] = -V4[3];
      for (let i = 0; i < 4; i++) out[fn[i]] = V4[i] * (1 - e) + V4[i] ** 3 * e;
      out.sprung = true; out.thr = (out.thr + 1) / 2; this._nav(out, st, dt, V4[0], V4[1], 0); for (const a in PADBTN) { let d = false; for (const i of PADBTN[a]) d = d || btn(g, st.lay, i); out.down[a] = d; }
    }
    let any = false; for (const b of g.buttons) any = any || b.pressed; if (any && !st.anyWas) out.any = true; st.anyWas = any;
    for (const a in out.down) { out.hit[a] = out.down[a] && st.was[a] === false; st.was[a] = out.down[a]; } return out;
  },
  // sticks working a menu: nav once per push (again while held): 1 up, 2 right, 3 down, 4 left, 0 none. Pick and leave by leaning yaw right or left for a moment
  _nav(o, st, dt, x, y, yaw) {
    const nx = Math.abs(x) > 0.55 && Math.abs(x) >= Math.abs(y) ? Math.sign(x) : 0, ny = !nx && Math.abs(y) > 0.55 ? -Math.sign(y) : 0, dir = nx > 0 ? 2 : nx < 0 ? 4 : ny < 0 ? 1 : ny > 0 ? 3 : 0;
    if (nx !== st.nx || ny !== st.ny) { st.nx = nx; st.ny = ny; st.rep = 0.45; o.nav = dir; } else if (dir) { st.rep -= dt; if (st.rep <= 0) { st.rep = 0.16; o.nav = dir; } }
    const w = yaw > 0.6 ? 1 : yaw < -0.6 ? -1 : 0; if (w && !dir) { if (st.pk < 9) { st.pk += dt; if (st.pk > 0.35) { st.pk = 9; o[w > 0 ? 'navPick' : 'navBack'] = true; } } } else st.pk = w ? 9 : 0;
  },
  _keys(o, dt) {
    const go = GO; go.pitch = k('KeyW') - k('KeyS'); go.roll = k('KeyD') - k('KeyA'); go.thr = k('ArrowUp') - k('ArrowDown'); go.yaw = k('ArrowRight') - k('ArrowLeft'); o.live = true; o.gate = 'ready'; o.kind = 'keys'; o.sprung = true;
    for (const f of FNS) { const r = go[f] ? 3.2 : 7; kb[f] += clamp(go[f] * (keys.ShiftLeft ? 1 : 0.7) - kb[f], -r * dt, r * dt); o[f] = kb[f]; } o.thr = (o.thr + 1) / 2;
    for (const a in KEYHIT) { let h = false, d = false; for (const c of KEYHIT[a]) { h = h || !!keyHit[c]; d = d || !!keys[c]; } o.hit[a] = h; o.down[a] = d; } o.any = keyAny; return o;
  },
  // which device has just moved its sticks (over 0.4 from where they were first seen), or a flying key pressed: '' if none but `now`
  moved(now) { for (const g of this._pads) { const s = this._of(g); if (s.key === now) continue; for (let i = 0; i < 4; i++) if (Math.abs((g.axes[i] || 0) - (s.base[i] || 0)) > 0.4) { for (let j = 0; j < s.base.length; j++) s.base[j] = g.axes[j]; return s.key; } } if (now !== 'keys') for (const c of FLY) if (keyHit[c]) return 'keys'; return ''; },
  settle(key) { for (const g of this._pads) { const s = this._of(g); if (s.key !== key) for (let j = 0; j < s.base.length; j++) s.base[j] = g.axes[j]; } },
  buzz(key, k) { for (const g of this._pads) if ('pad' + g.index === key) { const v = g.vibrationActuator; if (v && v.playEffect) v.playEffect('dual-rumble', { duration: 90 + k * 120, strongMagnitude: k, weakMagnitude: k * 0.6 }).catch(() => {}); } },
  forget(index) { delete this._st[index]; },
  // call last thing every frame
  endFrame() { keyAny = false; for (const c in keyHit) if (keyHit[c]) keyHit[c] = false; }
};
const blank = () => ({ roll: 0, pitch: 0, yaw: 0, thr: 0, sprung: false, hit: {}, down: {}, picks: {}, dial: 0, live: true, kind: 'keys', gate: 'ready', nav: 0, navPick: false, navBack: false, any: false }), KB = blank(), GONE = blank(), GO = { roll: 0, pitch: 0, yaw: 0, thr: 0 }, V4 = [0, 0, 0, 0], k = c => keys[c] ? 1 : 0;

// which of its three positions a switch is in, or -1: Chrome shows a parked switch as 0 until it has moved, so 0 counts only once another value was seen
function place(s, g, seen) { const v = g.axes[s.a] || 0; if (Math.abs(v) > 0.3) seen[s.a] = true; if (!seen[s.a]) return -1; let b = 0; for (let i = 0; i < 3; i++) if (Math.abs(v - s.at[i]) < Math.abs(v - s.at[b])) b = i; return b; }
export function niceName(g) { const s = String(g.id).replace(/\s*\((?:STANDARD GAMEPAD )?(?:Vendor|vendor)[^)]*\)\s*$/, '').replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').replace(/\s+/g, ' ').trim(); if (/SN30|SF30/i.test(s)) return '8BitDo SN30 Pro'; if (/T16/i.test(s)) return 'Jumper T16'; if (isDJI(g)) return 'DJI controller'; return s || 'Controller'; }
function axisOf(g, m) {
  if (!m) return 0; const v = g.axes[m.i]; if (!Number.isFinite(v)) return 0;
  const up = m.hi - m.mid, dn = m.mid - m.lo, x = (v - m.mid) * Math.sign(m.hi - m.lo);
  return clamp(x >= 0 ? x / Math.max(0.05, Math.abs(up)) : x / Math.max(0.05, Math.abs(dn)), -1, 1);
}
function stick(x, y, at) { x = +x || 0; y = +y || 0; const m = Math.hypot(x, y), D = 0.09, k = m <= D ? 0 : Math.min(1, (m - D) / (0.95 - D)) / m; V4[at] = x * k; V4[at + 1] = y * k; }
function btn(g, lay, i) {
  const r = lay ? lay[i] : i; if (r === undefined) return false;
  if (Array.isArray(r)) return (g.axes[g.axes.length + r[1]] || 0) * r[2] > 0.5;
  const b = g.buttons[r]; return !!b && (b.pressed || b.value > 0.4);
}
