// Canopy — js/game.js: puts it all on the page: loads the jungle, the title over the tour, then you hang at the start and fly. The loop, the settings, what is seen and
// heard when something happens. The flying itself is js/fly/flight.js, the camera js/fly/eye.js.
// There are two worlds: the round jungle (J), for free flight and the dogfight, and the river (R, js/grow/river.js), in the seven-inch: for the journey (trip, js/journey/journey.js) and for Cruise, or, a river of its own, for the run before the storm (race, js/run/run.js) in the five-inch. One at a time is on the card; travel() goes over.
// All places here are true metres; only what is handed to the stage has its origin taken off (O, from stage.follow).
//   ?plain  the grey stand-in forest (no journey in it)       ?q=high|low  quality for this visit       ?seed=n       ?auto  straight into the air (tests and pictures)       ?auto=fight  straight into a fight, ?auto=cruise or journey up the river, ?auto=run before the storm       ?auto=cruise&from=17  Cruise from that kilometre on, for looking (the snow lies from 15.8): where you have really been is left as it was       ?auto=snow  Cruise in the snow
// window.GAME is there for tests: GAME.bot(flight, dt) gives the sticks; GAME.hold = true stops the loop, then GAME.run(seconds) flies on and draws one picture.
import { SEED } from './const.js';
import { Flight, FLIGHTS, upriver, upstream } from './fly/flight.js';
import { Eye, VIEWS } from './fly/eye.js';
import { Input, ORDERS } from './fly/input.js';
import { Menu } from './fly/menu.js';
import { load, save } from './fly/store.js';
import { Racer, loopLine, nearestOn, Riverline, Cruiser, Traveller } from './fly/course.js';
import { CRAFT, CRUISER } from './fly/craft-spec.js';
import { Craft } from './craft.js';
import { Hud, AMBER, RED } from './hud.js';
import { Sound } from './sound.js';
import { Fight, RIVALS, DAMAGE, GOALS } from './fight/fight.js';
import { Nav } from './fight/nav.js';
import { FightFx } from './fight/fx.js';
import { Noises } from './fight/noises.js';
import { Display } from './fight/display.js';
import { ARENAS, PICKS } from './grow/arenas.js';
import { Journey, TUNE, STAGE, LAST } from './journey/journey.js';
import { Posts } from './journey/posts.js';
import { Run, STORMS, runner, tight } from './run/run.js';
import { ghostly } from './run/ghost.js';
import { shine, hour, chill, breathe, air, Lightning } from './render/lights.js';
import { CLIMB } from './grow/climate.js';
const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, painted = () => new Promise(r => requestAnimationFrame(() => setTimeout(r)));

// ---------------------------------------------------------------- settings
const slow = () => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return /intel|llvmpipe|swiftshader/i.test(n); } catch { return false; } };
const S = Object.assign({ view: 'fpv', tilt: 15, blades: 3, vol: 0.7, osd: true, arena: 'jungle' }, load('set') || {}); S.flight = Object.assign({ radio: 'level', pad: 'easy', keys: 'easy' }, S.flight); S.fight = Object.assign({ rival: 'rookie', damage: 'parts', goal: 5, lock: true }, S.fight); S.auto = Object.assign({ radio: true, pad: false, keys: false }, S.auto);      // auto: the guns fire by themselves when they are on target (a radio has no triggers)
if (ARENAS[Q.get('arena')]) S.arena = Q.get('arena'); if (!ARENAS[S.arena]) S.arena = 'jungle';
const card = slow() ? 'slow' : 'fast'; S.picture = Object.assign({ slow: 'low', fast: 'high' }, S.picture); let quality = Q.get('q') || S.picture[card];      // chosen apart for each graphics card, as serve.py --intel shares these settings
const low = s => s[0].toLowerCase() + s.slice(1), place = () => { const n = Q.has('plain') ? 'The jungle' : ARENAS[S.arena].name; return n.startsWith('The ') ? n : 'The ' + low(n); }, grown = () => Q.has('plain') ? 'the jungle' : low(ARENAS[S.arena].name);      // the picked arena in a sentence: "The winter wood to yourself", "Growing winter wood"
const keep = () => save('set', S), cycle =(list, now, d) => list[(list.indexOf(now) + d + list.length) % list.length], nameOf = (list, id) => list.find(x => x.id === id).name;
const NOTES = { 1: 'Left stick: yaw and pitch. Right stick: roll and throttle.', 2: 'Left stick: yaw and throttle. Right stick: roll and pitch.', 3: 'Left stick: roll and pitch. Right stick: yaw and throttle.', 4: 'Left stick: roll and throttle. Right stick: yaw and pitch.' }, WORDS = { 2: 'Two blades', 3: 'Three blades', 4: 'Four blades' };
const auto = () => kind === 'radio' || !!S.auto[kind], pickOf = (list, now, d) => cycle(list.map(x => x.id), now, d), duel = () => !!fight, setFight = (k, v) => { S.fight[k] = v; keep(); }, round = () => !R;
const WAYS = ['fight', 'free', 'journey', 'run', 'cruise', 'snow'], RIVERS = [SEED, 11, 3];     // the rivers one can have, by seed: a robot flew each of them to the third camp (tools/test-journey.mjs --long)
const seed = +(Q.get('seed') || SEED), bed = () => +(Q.get('seed') || load('bed') || RIVERS[0]), reached = () => (load('river') || {})[bed()] || 0, keepRiver = k => save('river', { ...load('river'), [bed()]: k }), km = k => (k * PIECE / 1000).toFixed(1);      // how far up the river you have been, in its pieces
const saved = () => (load('trip') || {})[bed()] || null, keepTrip = s => save('trip', { ...load('trip'), [bed()]: s && { ...s, lit: { ...s.lit } } }), squall = () => +(Q.get('seed') || load('storm') || STORMS[0]), record = () => (load('runs') || {})[squall()] || null, masts = () => { const s = saved(); return s ? Object.keys(s.lit).filter(m => +m).length : 0; }, some = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');      // the journey: where you are on it, and how many masts you have lit
const rows = [
  { id: 'resume', label: 'Resume' },
  { id: 'arena', label: 'Arena', value: () => nameOf(PICKS, S.arena), turn: d => { S.arena = pickOf(PICKS, S.arena, d); keep(); }, note: () => PICKS.find(a => a.id === S.arena).note + '.' + (here() ? '' : ' Pick Start again to go there.'), when: () => round() && !Q.has('plain') },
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
  { id: 'blades', label: 'Propellers', value: () => WORDS[S.blades], turn: d => setBlades(cycle([2, 3, 4], S.blades, d)), note: () => ({ 2: 'Less push, quicker to spin up, slides further.', 3: 'What it was built with.', 4: 'More push and grip, slower to spin up.' })[S.blades], when: () => round() || !!race },
  { id: 'quality', label: 'Picture quality', value: () => quality === 'low' ? 'Low' : 'High', turn: () => setQuality(quality === 'low' ? 'high' : 'low'), note: () => quality === 'low' ? 'Plainer and lighter.' : 'For the NVIDIA card.' },
  { id: 'vol', label: 'Sound', value: () => S.vol ? Math.round(S.vol * 100) + '%' : 'Off', turn: d => setVol(S.vol + d * 0.1) },
  { id: 'camp', label: 'Back to the camp', note: () => 'To the last camp, with a fresh pack. The masts you lit stay lit.', when: () => !!trip && !trip.free, sure: () => trip && trip.back > 0.3 ? `It is ${trip.back.toFixed(1)} km back. Pick it once more to go.` : null },
  { id: 'again', label: 'Start again', note: () => race ? 'Back to where the run starts.' : visit ? 'Back to where the snow begins.' + (reached() ? ` Cruise the river still goes on from kilometre ${km(reached())}.` : '') : trip ? `Back to the first camp${masts() ? `, with all ${some(masts(), 'mast')} dark again` : ''}.` : R && reached() ? `Back to where the river begins. You have come to kilometre ${km(reached())}.` : '', sure: () => trip && masts() ? `This puts out ${masts() === 1 ? 'the mast' : `all ${masts()} masts`} you lit. Pick it once more to do it.` : null },
  { id: 'river', label: 'Another river', note: () => 'The same jungle, another valley, and masts that nobody has lit.', when: () => !!trip && trip.free && !Q.has('seed') },
  { id: 'storm', label: 'Storm', value: () => `${STORMS.indexOf(squall()) + 1} of ${STORMS.length}`, turn: d => { if (!Q.has('seed')) save('storm', cycle(STORMS, squall(), d)); }, note: () => { const b = record(); return `Each has a jungle of its own. ${b ? `Your best in this one is ${Math.floor(b.dist)} m.` : 'You have not flown this one yet.'}${state === 'result' || there('run') ? '' : ' Pick Start again to go there.'}`; }, when: () => !!race },
  { id: 'fight', label: 'Dogfight', when: () => !fight },
  { id: 'free', label: 'Free flight', when: () => !!fight || !!R, hint: () => place() + ' to yourself' },
  { id: 'journey', label: 'The journey', when: () => !trip, hint: () => { const s = saved(), n = masts(); return !s || !n && !s.secs ? 'Light the masts, camp by camp' : s.done ? 'All the way up' : s.at ? s.at % STAGE ? `On from mast ${s.at}` : `On from camp ${s.at / STAGE}` : 'On from the first camp'; }, note: () => `${some(LAST, 'mast')} to light up the river, ${LAST / STAGE} camps with a fresh pack, and a picture that lasts from one mast to the next.` },
  { id: 'run', label: 'Outrun the storm', when: () => !race, hint: () => { const b = record(); return b ? `Your best is ${Math.floor(b.dist)} m` : 'How far do you get?'; }, note: () => 'A storm comes up behind you, faster and faster, and the gaps get tighter. Every gap you thread holds it back.' },
  { id: 'cruise', label: 'Cruise the river', when: () => !R || !!trip || !!race || visit, hint: () => reached() ? `On from kilometre ${km(reached())}` : 'No end, and no hurry', note: () => reached() ? `On from kilometre ${km(reached())}.` : 'A jungle river without an end, in a bigger, calmer quad.' },
  { id: 'snow', label: 'Cruise in the snow', when: () => !R || !!trip || !!race || !visit, hint: () => 'Where the river freezes over', note: () => `The same river from kilometre ${km(SNOW)}, where the first snow lies. How far you have come on it stays as it was.` }
];

// ---------------------------------------------------------------- what there is
let R = null;
const canvas = $('view'), hud = new Hud($('osd')), eye = new Eye(), menu = new Menu($('ui'), rows, { pick: id => { if (state === 'result') state = 'pause'; if (id === 'resume') resume(); if (id === 'again') { resume(); again(); } if (WAYS.includes(id)) play_(id); if (id === 'camp') { resume(); home(); } if (id === 'river') another(); }, alone: () => round() || !!race, play: id => start(startKey || 'keys', startKind || 'keys', id) }), L = { fpv: 0, blur: 0, noise: 0, static: 0, snow: 0 };
let grow, stage, J, flight, craft, line, sound, state = 'load', dev = 'keys', kind = 'keys', t = 0, last = 0, glitch = 0, ramp = 1, clicked = false, frozen = false, dirty = 0, picks = {}, flick = 0, flickT = 0, gone = false, fight = null, fx, noises, display, held = false;
const PIECE = 60, HERE = [0, 0], SEEN = [0, 0, 0]; let race = null, endT = 0, mile = 0, gloom = 0, trip = null, posts = null, homeT = 0, beepT = 0, linkT = 0, O = HERE, crafts = {}, best = 0, visit = false;      // best: the furthest piece of the river
// visit: Cruise in the snow. It is Cruise, begun a little before the first snow (js/grow/climate.js) so that one flies into it, and it keeps nothing: how far you have really come stays what it was
const SNOW = Math.floor((CLIMB[0] + CLIMB[1]) / 2 / PIECE) /* where the river freezes: white from the first second, not a minute of jungle before it */,keeps = () => !visit && !Q.has('from');
if (!S.osd) hud.toggle();
addEventListener('error', e => console.error('PAGE ' + e.message + ' ' + (e.filename || '') + ':' + e.lineno)); addEventListener('unhandledrejection', e => console.error('PAGE ' + (e.reason && e.reason.stack || e.reason)));

async function begin() {
  menu.show('load'); menu.progress(0, 'Finding the way in'); await painted(); let Stage, growJungle;
  if (Q.has('plain')) { const m = await import('./fly/stand-in.js'); growJungle = m.growJungle; Stage = await m.plainStage(); } else [{ Stage }, { growJungle }] = await Promise.all([import('./render/stage.js'), import('./grow/index.js')]);
  const part = (a, b, what) => k => menu.progress(a + (b - a) * clamp(k, 0, 1), what); stage = new Stage(canvas, { quality }); fit();
  part(0.02, 0.02, 'Bringing in leaves and bark')(0); await stage.load(f => 'assets/' + f, part(0.02, 0.5)); menu.progress(0.52, 'Growing ' + grown()); await painted();
  grow = () => growJungle({ seed, arena: S.arena, meshes: stage.meshes, density: 1, surfaces: stage.assets?.json?.surfaces }); J = await grow(); menu.progress(0.72, 'Letting the light in'); await painted(); await stage.setWorld(J, part(0.72, 0.92)); menu.progress(0.93, 'Listening'); await painted();
  flight = new Flight(J, { flight: S.flight.keys, blades: S.blades, sprung: true }); flight.on = ON; line = loopLine(J.tour); eye.s = nearestOn(line, J.spawn.p);
  sound = new Sound(); await sound.begin(J, S.blades); sound.volume(S.vol); noises = new Noises(sound); fx = new FightFx(stage, J); display = new Display($('osd'), stage); menu.progress(0.97, 'Spinning up'); await painted(); if (J.routes) Nav.of(J);
  // the quad, and one picture of it now, so nothing is built in the middle of the first flight
  craft = crafts.five = new Craft(stage, S.blades); craft.setTilt(S.tilt); stage.scene.add(craft.root); view(0.016); glance(); menu.progress(1); state = 'title'; eye.fresh = true; if (stage.snap) stage.snap();
  Input.poll(); Input.moved(''); draw(0.016); await painted(); menu.show('title'); last = performance.now(); requestAnimationFrame(frame); if (Q.has('auto')) await start('keys', 'keys', WAYS.includes(Q.get('auto')) ? Q.get('auto') : 'free'); window.READY = true;
}
// one picture of the craft from behind, while a page covers it
function glance() { craft.root.visible = true; eye.chase(0.016, flight.pose, flight.quad, flight.J.solids, aspect()); lens(0, 0); look(); sky(0); craft.update(0, flight.pose, flight.quad.mw, O); if (R && !race && posts) { stage.sparks?.clear(); stage.flashes?.clear(); posts.update(0.016, R, trip, eye.p, O); } stage.render(0.016, 0); craft.root.visible = false; }
// to the river, from its piece k on (s: on the journey, from where that says; storm: the river of the run), or back to the round jungle (null), behind the loading page. What was there before gives its memory back
async function travel(k, s = null, storm = false) {
  duelOff(); sound.frame(0, null, eye.p, eye.yaw, false, 0, 1); noises.frame(0, null, null, eye.p, eye.yaw, false, 1); state = 'load'; hud.visible = false; craft.root.visible = false; menu.show('load'); menu.progress(0, storm ? 'Ahead of the storm' : k !== null ? 'Up the river' : here() ? 'Back to ' + low(place()) : 'Growing ' + grown()); await painted(); const part = (a, b, what) => x => menu.progress(a + (b - a) * clamp(x, 0, 1), what); if (R) { R.end(); R = null; trip = race = null; homeT = 0; visit = false; }
  if (k !== null) {
    const { River } = Q.has('plain') ? await import('./fly/stand-in.js') : await import('./grow/river.js'), N = new River({ seed: storm ? squall() : bed(), run: storm, meshes: stage.meshes, surfaces: stage.assets?.json?.surfaces }); try { await N.begin(k, part(0.02, 0.6, 'Growing the banks')); await stage.setRiver(N, part(0.6, 0.94, 'Letting the light in')); } catch (e) { N.end(); throw e; }
    R = N; fx.J = R; best = k; const o = { flight: S.flight[kind], sprung: kind !== 'radio', radio: kind === 'radio' };
    if (storm) { flight = runner(R, { ...o, blades: S.blades }); race = new Run(R, flight, record()); race.on = CHASE; posts?.hide(); craft = crafts.five; if (craft.n !== S.blades) craft.setBlades(S.blades); eye.craft = CRAFT; sound.enter(R); sound.setBlades(S.blades); } else {
    flight = s ? upstream(R, TUNE.pack, o) : upriver(R, o); if (s) { trip = new Journey(R, flight, s); trip.on = TRIP; trip.begin(); } posts ||= new Posts(stage); posts.begin(); if (!crafts.seven) { crafts.seven = new Craft(stage, 3, true); stage.scene.add(crafts.seven.root); } craft = crafts.seven; eye.craft = CRUISER; sound.enter(R, CRUISER); sound.setBlades(3); }
    flight.on = ON;
  } else { posts?.hide(); fx.J = J; if (!here()) { J = await grow(); fx.J = J; line = loopLine(J.tour); part(0.3, 0.3, 'Letting the light in')(0); await painted(); if (J.routes) Nav.of(J); } await stage.setWorld(J, part(0.35, 0.94, 'Letting the light in')); flight = new Flight(J, { flight: S.flight[kind], blades: S.blades, sprung: kind !== 'radio', radio: kind === 'radio' }); flight.on = ON; craft = crafts.five; if (craft.n !== S.blades) craft.setBlades(S.blades); eye.craft = CRAFT; sound.enter(J); sound.setBlades(S.blades); }
  craft.setTilt(S.tilt); hud.river(!!R, trip, race); menu.progress(0.96, 'Spinning up'); for (let i = 0; i < 5; i++) { eye.fresh = true; glance(); await painted(); } if (stage.snap) stage.snap(); menu.progress(1); last = performance.now();
}
// to where you had come. If the river does not grow there, a little before it, or from its beginning
// snow: to where the snow begins, or a little before it, and nowhere else: the beginning would not be what was asked for
async function upwards(snow) { const k = snow ? SNOW : Q.has('from') ? Math.max(0, Math.floor(+Q.get('from') * 1000 / PIECE) || 0) : reached(), tries = [...new Set(snow ? [k, k - 6] : [k, Math.max(0, k - 6), 0])]; for (const j of tries) try { await travel(j); visit = !!snow; return; } catch (e) { if (j === tries.at(-1)) throw e; console.error(e); } }
// on the journey, to the mast you were at last. If the river does not grow there, to the one before it
async function onwards(s = saved()) { s = s ? { ...s } : { at: 0, soc: 1, lit: {} }; for (;;) try { return await travel(Journey.piece(s), s); } catch (e) { if (!s.at) throw e; console.error(e); s.at--; } }
const here = () => !J?.arena || J.arena === S.arena;      // is the round jungle the arena that was picked
const there = what => what === 'run' ? !!race && R.seed === squall() : what === 'cruise' ? R && !trip && !race && !visit : what === 'snow' ? R && !trip && !race && visit : what === 'journey' ? !!trip : !R && here();      // is this the world for it already
// into the world that a way to play needs. False if the river would not load: then it is the round jungle, and free flight
async function reach(what) {
  const river = what !== 'fight' && what !== 'free';
  try { if (what === 'cruise' || what === 'snow') await upwards(what === 'snow'); else if (what === 'journey') await onwards(); else if (what === 'run') await travel(0, null, true); else if (!there(what)) await travel(null); return true; } catch (e) { console.error(e); try { if (!river) S.arena = 'jungle'; await travel(null); } catch (e) { menu.fail('It would not load. Close the window and start Canopy again.'); throw e; } setTimeout(() => hud.say(river ? 'THE RIVER WOULD NOT LOAD' : 'THE ARENA WOULD NOT LOAD', '', 4), 300); return false; }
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

async function start(key, k, what = 'free') { if (state === 'load') return; setDev(key, k); sound.unlock(); if (!there(what) && !await reach(what)) what = 'free'; await rewind(); state = 'play'; ramp = 1; frozen = false; glitch = 1; cut(); menu.show(null); hud.visible = true; hud.say('', '', 0.01); if (what === 'fight') duelOn(); else { duelOff(); off(); } }
// off from the start; on the journey, from where you are on it
function off() { if (race) { race.best = record(); race.begin(); endT = mile = gloom = 0; } else if (trip) { trip.begin(); homeT = 0; } else flight.start(); }
// the first pieces of a run's river are laid down again if they are gone: they were kept, so that takes a moment, not a loading page's time
async function rewind() { if (!race || R.fresh) return; const was = state; state = 'load'; hud.visible = false; menu.show('load'); menu.progress(0.05, 'Back to the start'); await painted(); await R.rewind(); await stage.catchUp?.(x => menu.progress(0.05 + 0.9 * x)); eye.fresh = true; state = was; }
// into a fight, with what is set now, and out of it
function duelOn() { duelOff(); if (!J.routes) { flight.start(); return; } fight = new Fight(J, flight, S.fight); fight.on = onFight; for (const x of [fx, noises, display]) x.begin(fight); fight.start(); }
function duelOff() { if (!fight) return; fight.end(); fight = null; for (const x of [fx, noises, display]) x.end(); }
async function play_(what) { if (state === 'load') return; if (!there(what) && !await reach(what)) what = 'free'; await rewind(); state = 'pause'; resume(); if (what === 'fight') duelOn(); else { duelOff(); off(); } glitch = 0.9; cut(); hud.hush(); }
async function again() { if (race) { await play_('run'); return; } if (trip) { keepTrip(null); trip = null; await play_('journey'); return; } if (R) { if (keeps()) keepRiver(0); best = 0; if (visit ? !R.ready(flight.home.p[2]) : Math.floor(-flight.home.p[2] / PIECE) || !R.ready(flight.home.p[2])) { await reach(visit ? 'snow' : 'cruise'); state = 'pause'; resume(); } } if (!R && !here()) { await play_(fight ? 'fight' : 'free'); return; } if (fight) duelOn(); else flight.start(); glitch = 0.9; cut(); hud.hush(); }
// back to the last camp with a fresh pack: at once if it still stands behind you, else behind the loading page
function home() { if (trip) return rejoin(trip.toCamp()); }
// to the mast or camp that s says
async function rejoin(s) { if (!trip || state === 'load') return; if (trip.posts.has(s.at)) { trip.begin(); homeT = 0; } else { try { await onwards(s); } catch (e) { console.error(e); await reach('free'); } state = 'pause'; resume(); off(); } glitch = 0.9; cut(); hud.hush(); }
async function another() { save('bed', RIVERS[(RIVERS.indexOf(bed()) + 1) % RIVERS.length]); if (saved()?.done) keepTrip(null); trip = null; await play_('journey'); }
function pause() { if (state !== 'play') return; state = 'pause'; sound.click(false); dirty = 1; menu.show('pause'); if (R && !race) hud.wake(); else hud.visible = false; }
function resume() { if (state !== 'pause') return; state = 'play'; ramp = 0.1; sound.click(true); menu.show(null); hud.visible = true; last = performance.now(); }

// ---------------------------------------------------------------- things that happen
const RESULT = 2.6;
function onFight(e) {
  fx.event(e); noises.event(e); display.event(e); const me = e.who && e.who.me; if (e.is === 'hurt' && me) { Input.buzz(dev, e.how === 'missile' ? 1 : 0.35); glitch = Math.max(glitch, e.how === 'missile' ? 0.9 : e.part === 'video' ? 0.75 : 0.35); } if (e.is === 'boom' && !me) { const d = Math.hypot(e.p[0] - flight.quad.p[0], e.p[1] - flight.quad.p[1], e.p[2] - flight.quad.p[2]); if (d < 9) { glitch = Math.max(glitch, 0.7 - d * 0.06); Input.buzz(dev, 0.5); } }
}
const ON = { hit: (v, mat, p, n) => onHit(v, mat, p, n), crash: (why, v) => onCrash(why, v), back: () => onBack(), window: (w, fresh) => onWindow(w, fresh), brush: w => race?.brushed(w), streak: n => onStreak(n) };
function onHit(v, mat, p, n) { sound.hit(v, mat); if (R && p && (mat === 'stone' || mat === 'snow' || mat === 'ice')) fx.knock([p[0] - O[0], p[1], p[2] - O[1]], n, v, mat);      /* up the river masonry gives grit and dust, snow and ice a white puff */ if (v > 1.2) { Input.buzz(dev, clamp(v / 6, 0.1, 0.8)); glitch = Math.max(glitch, clamp(v / 14, 0, 0.4)); } }
function onCrash(why, v) { if (fight) fight.crashed(fight.me, why); hud.hush(); Input.buzz(dev, 0.9); if (why === 'water') sound.splash(); if (why === 'hit') { const m = flight.quad.knockMat; sound.hit(Math.max(6, v), m === 'stone' || m === 'snow' || m === 'ice' ? m : 'hard'); glitch = 0.85; } }      // wood, earth and rock all crack alike; masonry, snow and ice are heard for what they are
function onBack() { glitch = 1; cut(); if (fight) fight.returned(fight.me); }
// a gap: in a fight it gives things, up the river it is only heard, in free flight it counts
function onWindow(w, fresh) { if (fight) { sound.window(1, w.level); fight.threaded(fight.me, w); return; } if (race) { if (race.threaded(w)) sound.window(race.row, race.dist > 2000 ? 3 : race.dist > 900 ? 2 : 1); return; } if (R) { sound.window(flight.streak, w.level); return; } const n = flight.windows.length, all = fresh && flight.found === n; sound.window(flight.streak, w.level); hud.say(all ? 'ALL ' + n + ' WINDOWS' : 'LEVEL ' + w.level, flight.streak > 1 ? flight.streak + ' IN A ROW' : fresh ? flight.found + ' OF ' + n : '', all ? 5 : 1.3); }
// the journey (js/journey/journey.js)
const TRIP = {
  mast: (m, P) => { sound.mast(P.camp); posts.flare(); Input.buzz(dev, 0.4); if (!P.camp) hud.say('MAST ' + m + ' IS LIT', trip.camp(m + 1) ? 'THE CAMP IS NEXT' : '', 2.6); },
  camp: (m, P) => { if (m < LAST) hud.say('CAMP ' + m / STAGE, 'LAND ON THE DECK FOR A FRESH PACK', 4); },
  pack: m => { sound.pack(); glitch = 1; cut(); hud.say('FRESH PACK', '', 2.4); },
  back: (why, to) => { if (why !== 'range' && why !== 'empty' && to) hud.say('', 'BACK TO THE LAST CLEAR SPOT', 1.8); },
  empty: () => { homeT = 2.4; trip.toCamp(); hud.say('PACK EMPTY', 'BACK TO THE LAST CAMP', 3, 3); },
  end: () => { hud.say('ALL THE WAY UP', 'THE RIVER GOES ON. SO CAN YOU', 7); },
  keep: () => keepTrip(trip.s)
};
function along(dt) { trip.step(dt); if (homeT > 0 && (homeT -= dt) <= 0) { homeT = 0; home(); return; } if (trip.stranded) { trip.stranded = false; rejoin(trip.s); return; } const w = trip.warn; if ((beepT -= dt) < 0 && (w === 'pack' || w === 'last') && flight.state === 'fly') { beepT = w === 'last' ? 1.6 : 7; sound.low(w === 'last'); } const k = trip.making || trip.swap / TUNE.swap; if (k > 0 && (linkT -= dt) < 0) { linkT = 0.16; sound.linking(k); } }
// the run before the storm (js/run/run.js)
const CHASE = {
  brush: () => hud.say('', 'BRUSHED IT: NO GROUND GAINED', 1),
  miss: (w, j) => { bolt.strike(); sound.thunder(0.04, 1); Input.buzz(dev, 0.5); hud.say('MISSED', `THE STORM JUMPS ${j} M`, 1.1, RED); },
  near: () => { sound.low(true); hud.say('', 'IT IS RIGHT BEHIND YOU', 1.4); },
  past: () => { sound.mast(true); hud.say('PAST YOUR BEST', '', 2, AMBER); },
  over: o => { endT = o.why === 'storm' ? 1.5 : 1.9; if (o.best) save('runs', { ...load('runs'), [R.seed]: race.keep() }); if (o.why === 'storm') { bolt.strike(); sound.thunder(0, 1); hud.say('THE STORM HAS YOU', '', 3, RED); } }
};
function chase(dt) { if (race.over) { if ((endT -= dt) <= 0) { state = 'result'; for (const k in calm) calm[k] = false; hud.visible = false; menu.outrun(race.over); } return; } race.step(dt); const m = Math.floor(race.dist / 500); if (m > mile) { mile = m; hud.say(m * 500 + ' M', `THE GAPS ARE DOWN TO ${tight(m * 500).toFixed(1)} M`, 1.8); } }
function onStreak(n) { if (fight || R) return; if (n > 1) sound.over(); if (n > 3) hud.say(n + ' IN A ROW', 'BEST ' + flight.best, 2); }

// ---------------------------------------------------------------- each frame
function frame(now) { requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, 0.05); last = now; if (!GAME.hold && !gone && dt > 0) step(dt, true); }
function step(dt, show) {
  Input.poll(); if (state === 'title') title(dt); else if (state === 'pause' || state === 'result') paused(dt); else if (state === 'play') play(dt);
  if (R && state !== 'load') { const v = flight.quad.v; R.follow(flight.quad.p, v); }
  if (show && state !== 'load' && (state !== 'pause' || dirty > 0)) { if (dirty > 0) dirty--; draw(state === 'pause' ? 0 : dt); } Input.endFrame(); clicked = false;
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
  const d = dt * ramp * (fight ? fight.rate : 1); t += d; if (!frozen || flight.state === 'hang') flight.step(d); gate = i.gate; if (trip) along(d); if (race) chase(d); if (state !== 'play') return;
  if (R) { const p = flight.quad.p, k = Math.floor(-p[2] / PIECE); if (R.ready(p[2])) { if (k > best && !trip && !race) { best = k; if (keeps()) keepRiver(k); } } else if (flight.state === 'fly') { if (R.bad?.has(k)) { flight.crash('range'); hud.say('THE RIVER ENDS HERE', 'START AGAIN IS IN THE MENU', 4); } else flight.float([...p], flight.quad.heading()); } }      // how far you came is kept for the next time. And if the river is not grown yet where you are, you wait for it; if it will not grow, you are put back
  if (fight) { const T = HANDS, w = i.down || {}; T.guns = !!(w.fire || s.guns); T.missile = !!(h.missile || s.missile); if (dev !== 'keys' && i !== BOT) { const K = Input.read('keys', 0); T.guns ||= K.down.fire; T.missile ||= K.hit.missile; } T.auto = auto(); T.rockets = T.auto && !(kind === 'radio' && Input.has(dev, 'missile')); T.tilt = S.tilt; fight.step(d, T); if (fight.state === 'over') { fight.rate = Math.min(1, fight.overT < 0.7 ? 0.3 : fight.rate + dt); if (fight.overT > RESULT) { state = 'result'; for (const k in calm) calm[k] = false; hud.visible = false; menu.result(fight); } } }
}
const HANDS = { guns: false, missile: false, auto: false, rockets: false, tilt: 15 };
let gate = 'ready'; const BOT = { live: true, gate: 'ready', hit: {}, st: null };
function act(h) { if (h.back) { pause(); return; } if (h.view) setView(cycle(VIEWS.map(v => v.id), S.view, 1)); if (h.mode) { setMode(cycle(FLIGHTS.map(f => f.id), flight.flight, 1)); sound.click(true); hud.say(nameOf(FLIGHTS, flight.flight), '', 1.2); } if (h.reset) { if (race) again(); else if (fight || R) hud.say('', 'START AGAIN IS IN THE MENU', 1.2); else again(); } if (h.lock && fight) { setLock(); sound.click(S.fight.lock); hud.say(S.fight.lock ? 'AUTO-LOCK ON' : 'AUTO-LOCK OFF', '', 1.2); } if (h.hide) { if (R && S.osd && hud.resting) hud.wake(); else { S.osd = hud.toggle(); keep(); } } }
const calm = {};
function paused(dt) { const at = state; if (state === 'result') t += dt; Input.each(key => { if (state !== at) return; const i = Input.read(key, dt), h = i.hit; if (state === 'result' && !calm[key]) { calm[key] = menu.settled && Math.abs(i.roll) < 0.3 && Math.abs(i.pitch) < 0.3 && Math.abs(i.yaw) < 0.3; return; } const dir = i.nav || (h.up ? 1 : h.right ? 2 : h.down ? 3 : h.left ? 4 : 0); if (dir) { menu.nav(dir); sound.click(dir < 3); } if ((h.back || h.cancel || i.navBack) && state === 'pause') resume(); else if (h.go || i.navPick) menu.pick(); }); }

// where the camera is and how good its picture
function view(dt) { if (state === 'title' || state === 'load') { eye.tour(dt, line, 2.4, aspect()); lens(0, dt); } else { if (S.view === 'fpv') eye.fpv(flight.pose, S.tilt, aspect()); else eye.chase(dt, flight.pose, flight.quad, flight.J.solids, aspect()); lens(S.view === 'fpv' ? 1 : 0.35, dt); } }
function lens(fpv, dt) {
  // breaking up: a burst after a knock, more and more of it towards the edge, all of it when the signal is lost
  glitch = Math.max(0, glitch - dt * (glitch > 0.5 ? 2.6 : 1.4)); let s = glitch * glitch; if ((flickT -= dt) < 0) { flickT = 0.04 + Math.random() * 0.22; flick = Math.random(); }
  if (state === 'play' || state === 'pause') { const g = flight.signal; if (g > 0) s = Math.max(s, g * g * 0.5 + (flick < g * 0.75 ? 0.25 + g * 0.5 : 0)); if (flight.state === 'tumble') s = Math.max(s, 0.16 + 0.25 * flick, flight.stay ? 0 : clamp((flight.stateT - flight.fall + 0.1) / 0.1, 0, 1)); if (flight.state === 'lost') s = flight.stay ? 0.6 : 1; if (fight) { const w = 1 - fight.me.parts.video; if (w > 0) s = Math.max(s, w * (flick < w * 0.55 ? 0.3 + 0.3 * flick : 0.07)); } }      // a camera that was hit goes on breaking up
  L.fpv = fpv; L.blur = fpv > 0.9 ? 0.6 : 0.5; L.noise = fpv > 0.9 ? 0.55 : 0.25; L.static = state === 'pause' ? 0 : clamp(s, 0, 1); L.snow = state !== 'play' ? 0 : trip ? trip.snow : race ? race.snow : 0; stage.lens(L);
}
function look() { const c = stage.camera; O = R ? stage.follow(eye.p[0], eye.p[2]) : HERE; if (fx.O[0] !== O[0] || fx.O[1] !== O[1]) { fx.clear(); fx.O[0] = O[0]; fx.O[1] = O[1]; }      /* the origin moved (every 256 m of river): what dust there is hangs on the old one */ c.position.set(eye.p[0] - O[0], eye.p[1], eye.p[2] - O[1]); c.quaternion.set(eye.q[0], eye.q[1], eye.q[2], eye.q[3]); if (Math.abs(c.fov - eye.fov) > 0.01) { c.fov = eye.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
// the light: up the river it goes with the distance, a day from the first camp to the last (js/render/lights.js); every arena has its own (js/grow/arenas.js)
const bolt = new Lightning(), rumble = (wait, near) => sound?.thunder(wait, near);
// On the run it is a golden evening, until the storm comes near: then it goes grey, and the rain begins
// c: how cold it is where the camera is, 0 jungle to 1 winter (js/grow/climate.js; the run is never cold): the light goes that far towards winter's, and so does what one hears
function sky(dt) {
  const l = stage.look; if (!l) return; const c = R && !race && R.cold ? R.cold(eye.p[2]) : 0; if (race) { const want = race.over?.why === 'storm' ? 1 : clamp((56 - race.lead) / 42, 0, 1); gloom += (want - gloom) * (1 - Math.exp(-dt * 0.9)); } if (R) breathe(race ? shine(l, 'gold', 'storm', gloom) : chill(shine(l, ...hour(-eye.p[2])), c), R.seed, -eye.p[2]); else { const A = ARENAS[J.arena || 'jungle']; shine(l, A.light); if (A.air) air(l, A.air); } stage.fire = stage.flashes.gain = R ? 1 : l.fire; bolt.step(dt, l, rumble); if (sound) { sound.rain = l.rain; sound.night = l.night; sound.winter = R ? c : J.winter || 0; }
}
function draw(dt) {
  view(dt); look(); sky(dt); const on = state === 'play' || state === 'pause' || state === 'result', chase = on && S.view === 'chase'; craft.root.visible = on; craft.seen = chase; if (on) craft.update(dt, flight.pose, flight.quad.mw, O); if (R) { SEEN[0] = eye.p[0] - O[0]; SEEN[1] = eye.p[1]; SEEN[2] = eye.p[2] - O[1]; } fx.update(dt, fight, on && !R ? flight : null, R ? SEEN : eye.p); if (race) { if (state === 'play' || state === 'pause') ghostly(stage, race, eye.p, O); } else if (R) { posts.update(dt, R, trip, eye.p, O); if (posts.tick && state === 'play') { const p = posts.tick.p; if (Math.hypot(p[0] - eye.p[0], p[1] - eye.p[1], p[2] - eye.p[2]) < 70) sound.beacon(p); } } stage.render(dt, t);
  if (on && state !== 'result') { hud.update(dt, flight, gate, S.view === 'fpv', fight); display.update(dt, fight, flight, S.view === 'fpv', trip, O, race); } noises.frame(dt, fight, on ? flight : null, eye.p, eye.yaw, S.view === 'fpv', state === 'pause' ? 0 : 1); sound.frame(dt, on ? flight : null, eye.p, eye.yaw, S.view === 'fpv', Math.max(L.static, L.snow * 0.55), state === 'pause' ? 0 : 1);
}

addEventListener('resize', () => { if (!stage) return; fit(); hud.resize(); if (display) display.resize(); dirty = 24; });
addEventListener('pointerdown', () => { clicked = true; if (sound) sound.unlock(); }); addEventListener('keydown', () => { if (sound) sound.unlock(); });
addEventListener('blur', () => { if (state === 'play' && !Q.has('auto') && !GAME.bot) pause(); }); addEventListener('gamepaddisconnected', e => Input.forget(e.gamepad.index)); document.addEventListener('visibilitychange', () => { last = performance.now(); if (sound) document.hidden ? sound.c.suspend() : sound.c.resume(); });      // a hidden page gets no more frames, so nothing would turn the motors down
// the graphics driver dropped the page (it can, after the laptop slept): load again, but not over and over
canvas.addEventListener('webglcontextlost', () => { if (gone) return; gone = true; if (sound) sound.c.suspend(); hud.visible = false; menu.show('load'); const k = 'canopy-lost', was = +sessionStorage.getItem(k) || 0; sessionStorage.setItem(k, Date.now()); if (Date.now() - was < 60000) menu.fail('The graphics card dropped the picture twice. Close the window and start Canopy again.'); else { menu.progress(0, 'The graphics card dropped the picture. Loading again'); setTimeout(() => location.reload(), 1500); } });

const GAME = window.GAME = {
  bot: null, hold: false, tilted: false, S, hud, eye, menu, L, Input, get flight() { return flight; }, get stage() { return stage; }, get sound() { return sound; }, get craft() { return craft; }, get state() { return state; }, get line() { return line; }, get J() { return J; }, get R() { return R; }, get trip() { return trip; }, get race() { return race; }, get posts() { return posts; }, get visit() { return visit; }, home, get origin() { return O; }, get t() { return t; },
  start: what => start('keys', 'keys', what), get fight() { return fight; }, get fx() { return fx; }, get noises() { return noises; }, get display() { return display; }, pause, resume, again, setView, setMode, setTilt, setBlades, setQuality, setLock, step,
  // flies on by itself for so many seconds, then draws: for pictures and tests
  run(secs) { GAME.hold = true; document.body.classList.add('still'); const n = Math.max(1, Math.round(secs * 60)); for (let i = 0; i < n; i++) { step(1 / 60, i > n - 25); if (i <= n - 25 && state !== 'pause') view(1 / 60); } return { state, p: flight.pose.p.map(v => +v.toFixed(2)), v: +Math.hypot(...flight.quad.v).toFixed(2), flight: flight.state, found: flight.found, streak: flight.streak }; },
  // a robot on the sticks, in Easy, along the tour; up the river, its easy way. The river grows while the page breathes, so there let it fly in real time (hold = false)
  // fire: it shoots too
  robot(speed = 5, fire = false) { if (R) { const l = new Riverline(R, 0, 0.25, flight.quad.p[2]), r = new (trip ? Traveller : Cruiser)(flight.quad, flight.pilot, l, { speed, at: nearestOn(l, flight.quad.p), journey: trip }); GAME.bot = (f, dt) => { if (f.state !== 'fly') { r.i = l.gone + nearestOn(l, f.quad.p); return REST; } return r.step(dt); }; return true; } const r = new Racer(flight.quad, flight.pilot, line, { speed, skill: 1, at: nearestOn(line, flight.quad.p) }); GAME.bot = (f, dt) => { if (f.state !== 'fly') { r.i = nearestOn(line, f.quad.p); return REST; } const s = r.step(dt); s.guns = fire && fight && fight.me.track; s.missile = fire && fight && fight.me.locked; return s; }; return true; }
};
const REST = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 };
begin().catch(e => { console.error(e); menu.fail('It would not start: ' + e.message); });
