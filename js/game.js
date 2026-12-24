// Canopy — js/game.js: puts it all on the page: loads the jungle, the title over the tour, then you hang at the start and fly. The loop, the settings, what is seen and
// heard when something happens. The flying itself is js/fly/flight.js, the camera js/fly/eye.js.
//   ?plain  the grey stand-in forest       ?q=high|low  quality for this visit       ?seed=n       ?auto  straight into the air (tests and pictures)       ?auto=fight  straight into a fight
// window.GAME is there for tests: GAME.bot(flight, dt) gives the sticks; GAME.hold = true stops the loop, then GAME.run(seconds) flies on and draws one picture.
import { SEED } from './const.js';
import { Flight, FLIGHTS } from './fly/flight.js';
import { Eye, VIEWS } from './fly/eye.js';
import { Input, ORDERS } from './fly/input.js';
import { Menu } from './fly/menu.js';
import { load, save } from './fly/store.js';
import { Racer, loopLine, nearestOn } from './fly/course.js';
import { Craft } from './craft.js';
import { Hud } from './hud.js';
import { Sound } from './sound.js';
import { Fight, RIVALS, DAMAGE, GOALS } from './fight/fight.js';
import { Nav } from './fight/nav.js';
import { FightFx } from './fight/fx.js';
import { Noises } from './fight/noises.js';
import { Display } from './fight/display.js';
const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, painted = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));

// ---------------------------------------------------------------- settings
const slow = () => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return /intel|llvmpipe|swiftshader/i.test(n); } catch { return false; } };
const S = Object.assign({ view: 'fpv', tilt: 15, blades: 3, vol: 0.7, osd: true }, load('set') || {}); S.flight = Object.assign({ radio: 'level', pad: 'easy', keys: 'easy' }, S.flight); S.fight = Object.assign({ rival: 'rookie', damage: 'parts', goal: 5, lock: true }, S.fight); S.auto = Object.assign({ radio: true, pad: false, keys: false }, S.auto);      // auto: the guns fire by themselves when they are on target (a radio has no triggers)
const card = slow() ? 'slow' : 'fast'; S.picture = Object.assign({ slow: 'low', fast: 'high' }, S.picture); let quality = Q.get('q') || S.picture[card];      // chosen apart for each graphics card, as serve.py --intel shares these settings
const keep = () => save('set', S), cycle = (list, now, d) => list[(list.indexOf(now) + d + list.length) % list.length], nameOf = (list, id) => list.find(x => x.id === id).name;
const NOTES = { 1: 'Left stick: yaw and pitch. Right stick: roll and throttle.', 2: 'Left stick: yaw and throttle. Right stick: roll and pitch.', 3: 'Left stick: roll and pitch. Right stick: yaw and throttle.', 4: 'Left stick: roll and throttle. Right stick: yaw and pitch.' }, WORDS = { 2: 'Two blades', 3: 'Three blades', 4: 'Four blades' };
const auto = () => kind === 'radio' || !!S.auto[kind], pickOf = (list, now, d) => cycle(list.map(x => x.id), now, d), duel = () => !!fight, setFight = (k, v) => { S.fight[k] = v; keep(); };
const rows = [
  { id: 'resume', label: 'Resume' },
  { id: 'rival', label: 'Rival', value: () => nameOf(RIVALS, S.fight.rival), turn: d => setFight('rival', pickOf(RIVALS, S.fight.rival, d)), note: () => RIVALS.find(r => r.id === S.fight.rival).note + '.' + (fight && fight.rival.id !== S.fight.rival ? ' From the next fight on.' : ''), when: duel },
  { id: 'damage', label: 'Damage', value: () => nameOf(DAMAGE, S.fight.damage), turn: d => setFight('damage', pickOf(DAMAGE, S.fight.damage, d)), note: () => DAMAGE.find(r => r.id === S.fight.damage).note + '.' + (fight && fight.damage !== S.fight.damage ? ' From the next fight on.' : ''), when: duel },
  { id: 'goal', label: 'First to', value: () => String(S.fight.goal), turn: d => setFight('goal', cycle(GOALS, S.fight.goal, d)), note: () => fight && fight.goal !== S.fight.goal ? 'From the next fight on.' : '', when: duel },
  { id: 'lock', label: 'Auto-lock', value: () => S.fight.lock ? 'On' : 'Off', turn: () => setLock(), note: () => S.fight.lock ? 'The guns turn a little after the rival, and missiles lock on to it.' : 'You aim. The guns and missiles go straight where the camera looks.', when: duel },
  { id: 'auto', label: 'Guns', value: () => auto() ? 'By themselves' : 'My trigger', turn: () => { if (kind === 'radio') return; S.auto[kind] = !S.auto[kind]; keep(); }, note: () => kind === 'radio' ? 'A radio has no trigger, so the guns fire whenever they are on target. Missiles go once locked' + (Input.has(dev, 'missile') ? ', or when you press C1.' : '.') : auto() ? 'They fire whenever they are on target. Missiles too, once locked.' : kind === 'pad' ? 'Right trigger fires, left trigger sends a missile.' : 'Space fires, E sends a missile.', when: duel },
  { id: 'mode', label: 'Flight mode', value: () => nameOf(FLIGHTS, flight.flight), turn: d => setMode(cycle(FLIGHTS.map(f => f.id), flight.flight, d)), note: () => FLIGHTS.find(f => f.id === flight.flight).note + '.' },
  { id: 'sticks', label: 'Sticks', value: () => 'Mode ' + Input.mode, turn: d => Input.setMode(cycle([1, 2, 3, 4], Input.mode, d)), note: () => NOTES[Input.mode] + ' For game pads; a radio has its own mode.' },
  { id: 'order', label: 'Radio channels', value: () => Input.order, turn: d => { Input.order = cycle(Object.keys(ORDERS), Input.order, d); }, note: () => 'The order your radio sends its sticks in. Wrong if roll does what yaw should.', when: () => !!Input.order },
  { id: 'view', label: 'Camera', value: () => nameOf(VIEWS, S.view), turn: d => setView(cycle(VIEWS.map(v => v.id), S.view, d)), note: () => S.view === 'fpv' ? 'From the camera on the quad.' : 'From behind.' },
  { id: 'tilt', label: 'Camera tilt', value: () => S.tilt + '\u00b0', turn: d => setTilt(S.tilt + d * 5), note: () => 'How far the camera on the quad looks up. More for flying fast.' },
  { id: 'blades', label: 'Propellers', value: () => WORDS[S.blades], turn: d => setBlades(cycle([2, 3, 4], S.blades, d)), note: () => ({ 2: 'Less push, quicker to spin up, slides further.', 3: 'What it was built with.', 4: 'More push and grip, slower to spin up.' })[S.blades] },
  { id: 'quality', label: 'Picture quality', value: () => quality === 'low' ? 'Low' : 'High', turn: () => setQuality(quality === 'low' ? 'high' : 'low'), note: () => quality === 'low' ? 'Plainer and lighter.' : 'For the NVIDIA card.' },
  { id: 'vol', label: 'Sound', value: () => S.vol ? Math.round(S.vol * 100) + '%' : 'Off', turn: d => setVol(S.vol + d * 0.1) },
  { id: 'again', label: 'Start again' },
  { id: 'fight', label: 'Dogfight', when: () => !fight },
  { id: 'free', label: 'Free flight', when: duel }
];

// ---------------------------------------------------------------- what there is
const canvas = $('view'), hud = new Hud($('osd')), eye = new Eye(), menu = new Menu($('ui'), rows, { pick: id => { if (state === 'result') state = 'pause'; if (id === 'resume') resume(); if (id === 'again') { resume(); again(); } if (id === 'fight' || id === 'free') play_(id); }, play: id => start(startKey || 'keys', startKind || 'keys', id) }), L = { fpv: 0, blur: 0, noise: 0, static: 0 };
let stage, J, flight, craft, line, sound, state = 'load', dev = 'keys', kind = 'keys', t = 0, last = 0, glitch = 0, ramp = 1, clicked = false, frozen = false, dirty = 0, picks = {}, flick = 0, flickT = 0, gone = false, fight = null, fx, noises, display, held = false;
if (!S.osd) hud.toggle();
addEventListener('error', e => console.error('PAGE ' + e.message + ' ' + (e.filename || '') + ':' + e.lineno)); addEventListener('unhandledrejection', e => console.error('PAGE ' + (e.reason && e.reason.stack || e.reason)));

async function begin() {
  menu.show('load'); menu.progress(0, 'Finding the way in'); await painted(); let Stage, growJungle;
  if (Q.has('plain')) { const m = await import('./fly/stand-in.js'); growJungle = m.growJungle; Stage = await m.plainStage(); } else [{ Stage }, { growJungle }] = await Promise.all([import('./render/stage.js'), import('./grow/index.js')]);
  const part = (a, b, what) => k => menu.progress(a + (b - a) * clamp(k, 0, 1), what); stage = new Stage(canvas, { quality }); fit();
  part(0.02, 0.02, 'Bringing in leaves and bark')(0); await stage.load(f => 'assets/' + f, part(0.02, 0.5)); menu.progress(0.52, 'Growing the jungle'); await painted();
  J = await growJungle({ seed: +(Q.get('seed') || SEED), meshes: stage.meshes, density: 1, surfaces: stage.assets?.json?.surfaces }); menu.progress(0.72, 'Letting the light in'); await painted(); await stage.setWorld(J, part(0.72, 0.92)); menu.progress(0.93, 'Listening'); await painted();
  flight = new Flight(J, { flight: S.flight.keys, blades: S.blades, sprung: true }); flight.on = { hit: onHit, crash: onCrash, back: onBack, window: onWindow, streak: onStreak }; line = loopLine(J.tour); eye.s = nearestOn(line, J.spawn.p);
  sound = new Sound(); await sound.begin(J, S.blades); sound.volume(S.vol); noises = new Noises(sound); fx = new FightFx(stage, J); display = new Display($('osd'), stage); menu.progress(0.97, 'Spinning up'); await painted(); if (J.routes) Nav.of(J);
  // the quad, and one picture of it now, so nothing is built in the middle of the first flight
  craft = new Craft(stage, S.blades); craft.setTilt(S.tilt); stage.scene.add(craft.root); view(0.016); craft.root.visible = true; eye.chase(0.016, flight.pose, flight.quad, J.solids, aspect()); lens(0, 0); look(); stage.render(0.016, 0); craft.root.visible = false; menu.progress(1); state = 'title'; eye.fresh = true; if (stage.snap) stage.snap();
  Input.poll(); Input.moved(''); draw(0.016); await painted(); menu.show('title'); last = performance.now(); requestAnimationFrame(frame); if (Q.has('auto')) start('keys', 'keys', Q.get('auto') === 'fight' ? 'fight' : 'free'); window.READY = true;
}
const aspect = () => innerWidth / innerHeight;
// on a big screen the jungle is drawn at no more than 1080 lines and stretched (the figures over it stay sharp): four times the pixels would be a quarter of the frames
function fit() { const k = Math.min(1, Math.sqrt(1920 * 1080 / (innerWidth * innerHeight))); stage.resize(Math.round(innerWidth * k), Math.round(innerHeight * k)); }

// ---------------------------------------------------------------- things you can set
function setMode(id) { if (id === flight.flight) return; flight.setFlight(id); S.flight[kind] = id; keep(); }
function setView(v) { if (v === S.view) return; S.view = v; keep(); cut(); }
function setTilt(d) { S.tilt = clamp(d, -20, 60); craft.setTilt(S.tilt); keep(); dirty = 12; }
function setLock() { setFight('lock', !S.fight.lock); if (fight) fight.autolock = S.fight.lock; }
function setBlades(n) { S.blades = n; flight.setBlades(n); craft.setBlades(n); sound.setBlades(n); keep(); dirty = 12; }
function setVol(v) { S.vol = Math.round(clamp(v, 0, 1) * 10) / 10; sound.volume(S.vol); keep(); }
async function setQuality(q) { quality = S.picture[card] = q; keep(); await stage.setQuality(q); cut(); }
function cut() { eye.fresh = true; if (stage.snap) stage.snap(); dirty = 24; }                     // the camera jumps: forget the last pictures (and while paused draw until the new one has settled)
// whoever flies: a radio, a pad or the keys, each with the flight mode it was last flown in. In the air it hangs until the new hands are ready
function setDev(key, k, say) { if (key !== dev && flight.state === 'fly') flight.float([...flight.quad.p], flight.quad.heading()); dev = key; kind = k; picks = {}; Input.settle(key); flight.setHands(k !== 'radio', k === 'radio'); flight.setFlight(S.flight[k]); if (say) hud.say(k === 'radio' ? 'RADIO' : k === 'pad' ? 'GAME PAD' : 'KEYBOARD', nameOf(FLIGHTS, flight.flight), 2); }

function start(key, k, what = 'free') { setDev(key, k); state = 'play'; ramp = 1; frozen = false; glitch = 1; cut(); menu.show(null); hud.visible = true; hud.say('', '', 0.01); sound.unlock(); if (what === 'fight') duelOn(); else { duelOff(); flight.start(); } }
// into a fight, with what is set now, and out of it
function duelOn() { duelOff(); if (!J.routes) { flight.start(); return; } fight = new Fight(J, flight, S.fight); fight.on = onFight; for (const x of [fx, noises, display]) x.begin(fight); fight.start(); }
function duelOff() { if (!fight) return; fight.end(); fight = null; for (const x of [fx, noises, display]) x.end(); }
function play_(what) { state = 'pause'; resume(); if (what === 'fight') duelOn(); else { duelOff(); flight.start(); } glitch = 0.9; cut(); hud.hush(); }
function again() { if (fight) duelOn(); else flight.start(); glitch = 0.9; cut(); hud.hush(); }
function pause() { if (state !== 'play') return; state = 'pause'; sound.click(false); dirty = 1; menu.show('pause'); hud.visible = false; }
function resume() { if (state !== 'pause') return; state = 'play'; ramp = 0.1; sound.click(true); menu.show(null); hud.visible = true; last = performance.now(); }

// ---------------------------------------------------------------- things that happen
const RESULT = 2.6;
function onFight(e) {
  fx.event(e); noises.event(e); display.event(e); const me = e.who && e.who.me; if (e.is === 'hurt' && me) { Input.buzz(dev, e.how === 'missile' ? 1 : 0.35); glitch = Math.max(glitch, e.how === 'missile' ? 0.9 : e.part === 'video' ? 0.75 : 0.35); } if (e.is === 'boom' && !me) { const d = Math.hypot(e.p[0] - flight.quad.p[0], e.p[1] - flight.quad.p[1], e.p[2] - flight.quad.p[2]); if (d < 9) { glitch = Math.max(glitch, 0.7 - d * 0.06); Input.buzz(dev, 0.5); } }
}
function onHit(v, mat) { sound.hit(v, mat); if (v > 1.2) { Input.buzz(dev, clamp(v / 6, 0.1, 0.8)); glitch = Math.max(glitch, clamp(v / 14, 0, 0.4)); } }
function onCrash(why, v) { if (fight) fight.crashed(fight.me, why); hud.hush(); Input.buzz(dev, 0.9); if (why === 'water') sound.splash(); if (why === 'hit') { sound.hit(Math.max(6, v), 'hard'); glitch = 0.85; } }
function onBack() { glitch = 1; cut(); if (fight) fight.returned(fight.me); }
function onWindow(w, fresh) { if (fight) { sound.window(1, w.level); fight.threaded(fight.me, w); return; } const n = flight.windows.length, all = fresh && flight.found === n; sound.window(flight.streak, w.level); hud.say(all ? 'ALL ' + n + ' WINDOWS' : 'LEVEL ' + w.level, flight.streak > 1 ? flight.streak + ' IN A ROW' : fresh ? flight.found + ' OF ' + n : '', all ? 5 : 1.3); }
function onStreak(n) { if (fight) return; if (n > 1) sound.over(); if (n > 3) hud.say(n + ' IN A ROW', 'BEST ' + flight.best, 2); }

// ---------------------------------------------------------------- each frame
function frame(now) { requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, 0.05); last = now; if (!GAME.hold && !gone && dt > 0) step(dt, true); }
function step(dt, show) {
  Input.poll(); if (state === 'title') title(dt); else if (state === 'pause' || state === 'result') paused(dt); else if (state === 'play') play(dt);
  if (show && (state !== 'pause' || dirty > 0)) { if (dirty > 0) dirty--; draw(state === 'pause' ? 0 : dt); } Input.endFrame(); clicked = false;
}
let startKey = '', startKind = '';
function title(dt) {
  t += dt; Input.each((key, k) => { if (state !== 'title') return; const i = Input.read(key, dt), h = i.hit, dir = i.nav || (h.up ? 1 : h.right ? 2 : h.down ? 3 : h.left ? 4 : 0); if (clicked && (!startKey || key !== 'keys')) { startKey = key; startKind = k; } if (dir) { menu.nav(dir); sound.click(dir < 3); } if (h.go || i.navPick || k === 'radio' && i.any) { startKey = key; startKind = k; menu.pick(); } });
}
function play(dt) {
  if (!GAME.bot) { const m = Input.moved(dev); if (m && (m !== 'keys' || kind === 'pad')) Input.each((key, k) => { if (key === m) setDev(key, k, true); }); }
  const i = GAME.bot ? (BOT.st = GAME.bot(flight, dt) || BOT.st, BOT) : Input.read(dev, dt), h = i.hit; if (!i.live) { setDev('keys', 'keys'); pause(); menu.note.textContent = 'The controller is gone. Plug it back in and move its sticks, or fly with the keys.'; return; }
  if (i !== BOT) { act(h); if (dev !== 'keys') act(Input.read('keys', dt).hit); if (state !== 'play') return; for (const a in i.picks) { const v = i.picks[a]; if (picks[a] === v) continue; picks[a] = v; if (a === 'view') setView(v); else if (a === 'mode') setMode(v); } if (i.dial && S.view === 'fpv') { S.tilt = clamp(S.tilt + i.dial * dt * 45, -20, 60); craft.setTilt(S.tilt); GAME.tilted = true; } else if (GAME.tilted) { GAME.tilted = false; S.tilt = Math.round(S.tilt); keep(); } }
  // a radio has to show its throttle at the bottom once before it may fly
  const st = flight.st, s = i.st || i; frozen = i.gate !== 'ready'; st.roll = s.roll; st.pitch = s.pitch; st.yaw = s.yaw; st.thr = frozen ? 0 : s.thr; ramp = Math.min(1, ramp + dt * 1.8); if (frozen && flight.state === 'fly') flight.float([...flight.quad.p], flight.quad.heading());      // the radio must show its throttle again: hang meanwhile, or it would drop the moment the stick is down
  const d = dt * ramp * (fight ? fight.rate : 1); t += d; if (!frozen || flight.state === 'hang') flight.step(d); gate = i.gate;
  if (fight) { const T = HANDS, w = i.down || {}; T.guns = !!(w.fire || s.guns); T.missile = !!(h.missile || s.missile); if (dev !== 'keys' && i !== BOT) { const K = Input.read('keys', 0); T.guns ||= K.down.fire; T.missile ||= K.hit.missile; } T.auto = auto(); T.rockets = T.auto && !(kind === 'radio' && Input.has(dev, 'missile')); T.tilt = S.tilt; fight.step(d, T); if (fight.state === 'over') { fight.rate = Math.min(1, fight.overT < 0.7 ? 0.3 : fight.rate + dt); if (fight.overT > RESULT) { state = 'result'; for (const k in calm) calm[k] = false; hud.visible = false; menu.result(fight); } } }
}
const HANDS = { guns: false, missile: false, auto: false, rockets: false, tilt: 15 };
let gate = 'ready'; const BOT = { live: true, gate: 'ready', hit: {}, st: null };
function act(h) { if (h.back) { pause(); return; } if (h.view) setView(cycle(VIEWS.map(v => v.id), S.view, 1)); if (h.mode) { setMode(cycle(FLIGHTS.map(f => f.id), flight.flight, 1)); sound.click(true); hud.say(nameOf(FLIGHTS, flight.flight), '', 1.2); } if (h.reset) { if (fight) hud.say('', 'START AGAIN IS IN THE MENU', 1.2); else again(); } if (h.lock && fight) { setLock(); sound.click(S.fight.lock); hud.say(S.fight.lock ? 'AUTO-LOCK ON' : 'AUTO-LOCK OFF', '', 1.2); } if (h.hide) { S.osd = hud.toggle(); keep(); } }
const calm = {};
function paused(dt) { const at = state; if (state === 'result') t += dt; Input.each(key => { if (state !== at) return; const i = Input.read(key, dt), h = i.hit; if (state === 'result' && !calm[key]) { calm[key] = menu.settled && Math.abs(i.roll) < 0.3 && Math.abs(i.pitch) < 0.3 && Math.abs(i.yaw) < 0.3; return; } const dir = i.nav || (h.up ? 1 : h.right ? 2 : h.down ? 3 : h.left ? 4 : 0); if (dir) { menu.nav(dir); sound.click(dir < 3); } if ((h.back || h.cancel || i.navBack) && state === 'pause') resume(); else if (h.go || i.navPick) menu.pick(); }); }

// where the camera is and how good its picture
function view(dt) { if (state === 'title' || state === 'load') { eye.tour(dt, line, 2.4, aspect()); lens(0, dt); } else { if (S.view === 'fpv') eye.fpv(flight.pose, S.tilt, aspect()); else eye.chase(dt, flight.pose, flight.quad, J.solids, aspect()); lens(S.view === 'fpv' ? 1 : 0.35, dt); } }
function lens(fpv, dt) {
  // breaking up: a burst after a knock, more and more of it towards the edge, all of it when the signal is lost
  glitch = Math.max(0, glitch - dt * (glitch > 0.5 ? 2.6 : 1.4)); let s = glitch * glitch; if ((flickT -= dt) < 0) { flickT = 0.04 + Math.random() * 0.22; flick = Math.random(); }
  if (state === 'play' || state === 'pause') { const g = flight.signal; if (g > 0) s = Math.max(s, g * g * 0.5 + (flick < g * 0.75 ? 0.25 + g * 0.5 : 0)); if (flight.state === 'tumble') s = Math.max(s, 0.16 + 0.25 * flick, flight.stay ? 0 : clamp((flight.stateT - flight.fall + 0.1) / 0.1, 0, 1)); if (flight.state === 'lost') s = flight.stay ? 0.6 : 1; if (fight) { const w = 1 - fight.me.parts.video; if (w > 0) s = Math.max(s, w * (flick < w * 0.55 ? 0.3 + 0.3 * flick : 0.07)); } }      // a camera that was hit goes on breaking up
  L.fpv = fpv; L.blur = fpv > 0.9 ? 0.6 : 0.5; L.noise = fpv > 0.9 ? 0.55 : 0.25; L.static = state === 'pause' ? 0 : clamp(s, 0, 1); stage.lens(L);
}
function look() { const c = stage.camera; c.position.set(eye.p[0], eye.p[1], eye.p[2]); c.quaternion.set(eye.q[0], eye.q[1], eye.q[2], eye.q[3]); if (Math.abs(c.fov - eye.fov) > 0.01) { c.fov = eye.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
function draw(dt) {
  view(dt); look(); const on = state === 'play' || state === 'pause' || state === 'result', chase = on && S.view === 'chase'; craft.root.visible = on; craft.seen = chase; if (on) craft.update(dt, flight.pose, flight.quad.mw); fx.update(dt, fight, on ? flight : null, eye.p); stage.render(dt, t);
  if (on && state !== 'result') { hud.update(dt, flight, gate, S.view === 'fpv', fight); display.update(dt, fight, flight, S.view === 'fpv'); } noises.frame(dt, fight, on ? flight : null, eye.p, eye.yaw, S.view === 'fpv', state === 'pause' ? 0 : 1); sound.frame(dt, on ? flight : null, eye.p, eye.yaw, S.view === 'fpv', L.static, state === 'pause' ? 0 : 1);
}

addEventListener('resize', () => { if (!stage) return; fit(); hud.resize(); if (display) display.resize(); dirty = 24; });
addEventListener('pointerdown', () => { clicked = true; if (sound) sound.unlock(); }); addEventListener('keydown', () => { if (sound) sound.unlock(); });
addEventListener('blur', () => { if (state === 'play' && !Q.has('auto') && !GAME.bot) pause(); }); addEventListener('gamepaddisconnected', e => Input.forget(e.gamepad.index)); document.addEventListener('visibilitychange', () => { last = performance.now(); if (sound) document.hidden ? sound.c.suspend() : sound.c.resume(); });      // a hidden page gets no more frames, so nothing would turn the motors down
// the graphics driver dropped the page (it can, after the laptop slept): load again, but not over and over
canvas.addEventListener('webglcontextlost', () => { if (gone) return; gone = true; if (sound) sound.c.suspend(); hud.visible = false; menu.show('load'); const k = 'canopy-lost', was = +sessionStorage.getItem(k) || 0; sessionStorage.setItem(k, Date.now()); if (Date.now() - was < 60000) menu.fail('The graphics card dropped the picture twice. Close the window and start Canopy again.'); else { menu.progress(0, 'The graphics card dropped the picture. Loading again'); setTimeout(() => location.reload(), 1500); } });

const GAME = window.GAME = {
  bot: null, hold: false, tilted: false, S, hud, eye, menu, L, Input, get flight() { return flight; }, get stage() { return stage; }, get sound() { return sound; }, get craft() { return craft; }, get state() { return state; }, get line() { return line; }, get J() { return J; }, get t() { return t; },
  start: what => start('keys', 'keys', what), get fight() { return fight; }, get fx() { return fx; }, get noises() { return noises; }, get display() { return display; }, pause, resume, again, setView, setMode, setTilt, setBlades, setQuality, setLock, step,
  // flies on by itself for so many seconds, then draws: for pictures and tests
  run(secs) { GAME.hold = true; document.body.classList.add('still'); const n = Math.max(1, Math.round(secs * 60)); for (let i = 0; i < n; i++) { step(1 / 60, i > n - 25); if (i <= n - 25 && state !== 'pause') view(1 / 60); } return { state, p: flight.pose.p.map(v => +v.toFixed(2)), v: +Math.hypot(...flight.quad.v).toFixed(2), flight: flight.state, found: flight.found, streak: flight.streak }; },
  // a robot on the sticks, in Easy, along the tour
  // fire: it shoots too
  robot(speed = 5, fire = false) { const r = new Racer(flight.quad, flight.pilot, line, { speed, skill: 1, at: nearestOn(line, flight.quad.p) }); GAME.bot = (f, dt) => { if (f.state !== 'fly') { r.i = nearestOn(line, f.quad.p); return REST; } const s = r.step(dt); s.guns = fire && fight && fight.me.track; s.missile = fire && fight && fight.me.locked; return s; }; return true; }
};
const REST = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 };
begin().catch(e => { console.error(e); menu.fail('It would not start: ' + e.message); });
