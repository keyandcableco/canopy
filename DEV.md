# Canopy (working title): how it is made

A grown-up FPV dogfight game for Greg: a quadcopter in a photoreal jungle, flying through windows made by tree limbs. This first build is the **look test**: one patch of
jungle to fly through, no enemies yet. If it isn't beautiful and smooth, we change course.

Plain JavaScript modules and three.js r160 (`vendor/three.module.min.js`), WebGL2 only (no WebGPU on this laptop), no build step, no npm packages. The flight code comes from `~/sky-sticks`.
Run: `/usr/bin/python3 serve.py --open` (port 8794) starts Chrome on the NVIDIA card, on the screen with the highest refresh rate, and stops when the window is shut. How to play and what to change: `README.md`.
The long-range modes are planned in `LONG-RANGE.md`: Cruise, the journey, and the places and light along the river are built, the gap run is not (studies and prototypes in `lab/long-range/`).

## Greg decided (2026-12-24)
- Real quad physics with a bit more power than life. Solo first. Both kinds of damage later (hits knock out a prop or the video feed; or a plain health bar), as a choice.
- Photoreal and free: CC0 scans. Futuristic (UFOs, no borrowed brands or films). Windows made by limbs. Propeller choice stays.
- The idea to build towards: a missile locks on, and you shake it off by threading a window too tight for it. So windows are data, not just scenery.

## The look we want
Not a clean 3D render: **footage from a good FPV camera in a real rainforest**, about 9 in the morning after rain.
- Dark, wet, deep understorey; bright haze between the trunks; hard sun shafts through holes in the canopy; dappled light on trunks and leaves; leaves glowing yellow-green when the sun is behind them.
- Depth by layers: near leaves almost black against bright mist, each row of trunks paler and bluer than the last, the far ones ghosts. The distance must never look like the edge of a set.
- Exposure like a camera: the shade is readable, holes in the canopy blow out softly to white. Muted, slightly warm highlights and cool green shadows. Never neon green, never flat grey.
- Scale: giants 30 to 40 m tall with buttress roots wider than a car; the quad is 25 cm across. Vines, moss, ferns growing on limbs, leaf litter, fallen logs, a dark shallow stream.
- Wide lens (about 110 degrees across), slight barrel distortion, motion blur, a little noise and softness.

## The machine
GTX 970M (6 GB) at 1920x1080. Target 60 frames a second: under 13 ms of GPU a frame at quality `high`. Intel HD 4600 is the fallback at quality `low` (30 fps, may look plainer). CPU is an old i7-4910MQ: under 4 ms of
JavaScript a frame for everything, no garbage made every frame. Loading under 15 s. It throttles over 84 °C, so don't run long jobs side by side.

**Measured 2026-12-24**, full-screen window, 14 s of the robot flying: laptop panel (60 Hz) 60 fps, frame gap median 16.6 ms, p99 19.9, GPU 11.5. TV (4K at 30 Hz) 28 fps and uneven: its refresh rate, not the drawing. Intel, `low`: about 25 fps, hidden window.
The game draws at most 1920x1080 and stretches the rest (`fit()` in js/game.js).

A hidden Chrome works on the card with plain `optirun`; a real window gets no WebGL at all, because primus gives Chrome other visual numbers than the desktop's. `tools/card-window.c` stands in for its libGL and translates; `serve.py` builds it the first
time into `~/.local/share/canopy/lib`. So always check a change to the launcher or the card with a real window (`shoot.mjs --window x,y`).

## Rules for the code
Metres, y up; a thing with yaw 0 faces -z; angles in radians unless a name says otherwise. One readable file per thing; short comments that say why. No libraries beyond three. No downloads: everything needed is in `scans/`.
Nothing random at run time in the world: `growJungle` takes a seed and gives the same jungle every time. Each part owns its files (below) and touches nobody else's.

| Part | Files | What |
|---|---|---|
| scans | tools/fetch-scans.py, scans/ (not in git) | the CC0 Poly Haven files as downloaded |
| bake | tools/bake*.py, assets/ | scans into small game files: LOD meshes, pictures, canopy branches, the sky light |
| grow | js/grow/*.js, tools/test-grow.mjs | the jungle itself: pure numbers, no three.js, runs in Node |
| render | js/render/*.js, view.html | everything you see of the world: light, shadow, leaves, mist, shafts, the camera's look |
| fly | js/fly/*.js, js/craft.js, js/hud.js, js/sound.js, js/game.js, index.html, style.css, serve.py, tools/test-fly.mjs, icon.svg | physics, sticks, the quad, the game around it |

### js/const.js (shared, fixed)
`SUN` (unit vector towards the sun), `HALF` (half the size of the grown square), `PLAY` (radius you may fly in), `SEED`.

### bake → assets/
`assets/assets.json`:
```js
{ surfaces: { forest_leaves_02: { size: 2.0 /* metres one repeat covers */, diff: 'surf/x_diff.jpg', nor: 'surf/x_nor.jpg', arh: 'surf/x_arh.jpg' }, ... },   // eleven surfaces, in the order of the layers the card draws them with: 0 to 2 bark, 3 to 5 ground, 6 rock_face_03, 7 mossy_rock, 8 snow_02, 9 large_sandstone_blocks_01, 10 concrete_layers_02. nor: OpenGL normals. arh: R ambient occlusion, G roughness, B height
  species: { fern_02: { diff: 'plants/fern_02_diff.webp' /* RGBA, colour bled out under the cut-out edge, alpha scaled per mip not needed */, nor: '..._nor.webp', arh: '..._arh.webp' /* R AO, G roughness, B how much light comes through: 0 bark, 1 thin leaf */, leaf: true }, ... },
  meshes: { fern_02_a: { species: 'fern_02', group: 'fern', lo: [x,y,z], hi: [x,y,z], lods: [ { tris, dist /* use it from this many metres on, at scale 1 */, v: [first vertex, count], i: [first index, count] }, ... ] }, ... },
  bin: 'meshes.bin', layout: { pos: [byte offset], nor: [..], uv: [..], col: [..], idx: [..] },      // whole file: pos Float32 x3, nor Int8 x4 (normalised, w 0), uv Float32 x2, col Uint8 x4, idx Uint32 (indices count from the mesh's own first vertex)
  env: { file: 'env.bin', w: 512, h: 256 } }      // Float16 RGBA, equirectangular, linear light, row 0 at the top (straight up), u=0.5 looks along -z
```
`col`: R baked ambient occlusion inside the plant; G sway (0 at the root or stem, 255 at a leaf tip); B a random number per leaf or frond (to vary tint and sway); A spare (255).
A mesh stands on its origin, y up, real size in metres. Groups: `fern`, `broad` (anthurium, calathea, weed), `small` (sorrel, periwinkle, small weeds, small fern), `shrub` (shrub_03, shrub_04), `epi` (what grows on limbs: small ferns, anthurium, sorrel),
`rock`, `log`, `stick`, `canopy` (leafy branch ends made from the pachira and other leaves: a piece 1.5 to 3.5 m across, growing along +y from its origin, with real leaves near and few flat cards far), `drape` (hanging leafy vine ends, growing along -y). `needle` (conifers: boughs growing along +y with their upper side to +z, and whole young trees on their foot; see Conifers).
Budget: under 54 MB on disk (52.3 used since the snow, the two kinds of masonry and the conifers came, 2026-12-28), under 1.2 GB on the card. The last LOD of every leafy mesh is under 24 triangles; the first under 2,500 (logs and rocks 6,000).

### grow → `growJungle({ seed, meshes /* assets.meshes, for sizes and groups */, density = 1 })` (js/grow/index.js)
```js
{ ground: { x0, z0, n, step, h: Float32Array(n*n) /* row by row, z then x: h[iz*n+ix] */, mix: Uint8Array(n*n*4) /* leaf litter, mud, moss, wet: 0..255 */ },
  height(x, z), waterY, winter,                  // the stream: water lies wherever the ground is below waterY. winter 1: snow lies and that water is ice (see Snow and ruins)
  bark: [ { pos: Float32Array, nor: Float32Array, uv: Float32Array /* metres round, metres along */, col: Uint8Array /* x4: R occlusion (255 open), G moss, B wet or dark, A sway */, idx: Uint32Array, surf: 0..2 /* bark_brown_02, japanese_camphor_bark, bark_willow_02; masonry is bark too, with surf 6, 7, 9 or 10: see Snow and ruins */, lo, hi } ],      // trunks, buttress roots, limbs, vines: cut into cells about 24 m across for culling
  items: { 'fern_02_a': Float32Array, ... },     // per mesh name, 10 numbers each: x, y, z, qx, qy, qz, qw, scale, tint (-1..1, dry to lush), occlusion (0..1, 1 open)
  sky: { o: [x,y,z], step, n: [nx,ny,nz], v: Uint8Array },      // how much of the sky each point of the air sees through the leaves, 0..255, x fastest then y then z
  solids,                                        // a Solids (js/fly/collide.js) with everything a quad can hit, `mat` 'hard' for wood and rock, 'leaf' for soft things; solids.ground = height (in winter the deck: ice where the stream is). Stonework has mat 'stone'
  windows: [ { c: [x,y,z], n: [nx,ny,nz], w, h, kind: 'limb'|'root'|'vine'|'log'|'fork'|'stone', level: 1..3, route /* its route, or -1: free-style, counts in any order */ } ],      // the gap's middle, the way through, its clear width and height
  spawn: { p: [x,y,z], yaw },
  tour: [[x,y,z], ...] }                          // a closed loop through many windows, clear of everything by 0.6 m, for the demo camera and for timing
```

### render → `new Stage(canvas, { quality: 'high'|'low' })` (js/render/stage.js)
```js
await stage.load(url => ..., onProgress)     // assets.json and the files. stage.meshes = assets.meshes afterwards
await stage.setWorld(jungle, onProgress)     // what growJungle gave
stage.scene                                  // three Scene in linear light; the fly part adds the quad and small effects here, with stage.material({...}) for things that must sit in the same light, shadow and mist
stage.flashes, stage.sparks, stage.fence     // short-lived lights, sparks and smoke, the edge of the area (js/render/flash.js, sparks.js, fence.js). js/fight/fx.js clears and fills them every picture; empty they cost nothing
stage.shock                                  // [x, y, z, metres the front has got]: a burst pushing the leaves, 0 for none
stage.mover.now                              // Matrix4 of the one guest that flies by itself (the rival): materials made with moves: true get its true motion blur
stage.camera                                 // PerspectiveCamera; fov is the real vertical one. The lens (barrel) is part of the picture stage makes
stage.lens({ fpv: 0..1, blur: 0..1, noise: 0..1, static: 0..1 })      // the FPV camera's look; static = video breaking up (a crash)
stage.render(dt, t)                          // one frame, HUD not included
stage.resize(w, h); stage.stats              // { gpuMs, cpuMs, tris, calls, scale }
await stage.setQuality(q)                    // one change at a time, the last wish wins; render() draws nothing until it is done
```
`view.html`: the world without the game. `?q=high|low&seed=`. `CAM(x, y, z, yawDeg, pitchDeg)`, `TOUR(s)` (0..1 along the tour), `WINDOW(i, back = 3)` (look through window i), `await BENCH(n = 120)` (n frames round the tour with the GPU
finished each time: { mean, p95, worst } ms, and the spot of the worst), `STAGE`, `JUNGLE`; `window.READY = true` when the first frame is up. By hand: drag to look, WASD to move.

### fly
`index.html`: `window.READY = true` when it can be flown, `window.GAME` for tests. The quad, its FPV and chase cameras, sticks (radio, pad, keys) and flight modes as in Sky Sticks.

A radio whose throttle has not been seen at the bottom (`gate` not 'ready') hangs the quad where it is, also in mid-air. A lost WebGL context reloads the page once a minute at most. A hidden page suspends the sound.

## The dogfight
Greg (2026-12-24): "this is great ... build the dogfight now"; and in free flight he wants "better indication that I'm traveling outside of range". Later: a "long-range FPV" mode through an endless jungle (on his tracker).

**The idea.** You, a five-inch quad with two small guns and a missile, against one rival in a bigger, faster-looking machine, among trees. Three things make it a fight and not target practice:
- **Windows are where you win.** A missile follows the path you flew, so a tree does not shake it off, but a window does: it bursts in the gap behind you. Threading one also cools the guns, gives a missile and mends something.
- **You fly, the guns do the last bit.** They swivel a few degrees after a target, sideways little, up and down more in the modes where the nose can't be raised. They overheat, so you shoot in bursts.
- **You always know what is happening.** The rival's eye swells before it shoots, a lock is heard and seen before the missile flies, and the display says where the rival, the missile, the nearest window and the edge are.
You shoot warm (amber), it shoots cold (cyan). Nothing in the jungle is cyan, so the rival, its shots and its missiles can always be found by colour.

**Files**
| File | What |
|---|---|
| js/fight/fight.js | the rules. Pure maths, runs in Node. `RULES`, `RIVALS`, `DAMAGE` at the top |
| js/fight/ace.js, nav.js, rival-spec.js | the rival's brain, its map of the open air, the numbers of its machine. Pure maths |
| js/fight/fx.js, rival.js | what it looks like: rounds, flashes, smoke, missiles, bursts, wreckage, the fence at the edge; the rival's machine |
| js/fight/noises.js | what it sounds like, made in Web Audio like js/sound.js |
| js/fight/display.js, js/hud.js | what the goggles show. js/fly/menu.js, style.css: the title, the pause rows, the page after a fight |
| tools/test-fight.mjs | whole fights without a picture |

**What there is to read.** `F` = the Fight (`GAME.fight` on the page, null in free flight).
- `F.state` 'count' (3-2-1, both hang) > 'live' > 'over' (slow motion, then the page after it); `F.time` seconds fought; `F.goal`; `F.winner`; `F.damage` 'parts' or 'bar'; `F.autolock` (Greg's switch, key L: off, your guns and missiles go straight where the camera looks; `lock` stays 0 and `track` means really on target); `F.rounds` [{ p, v, o (muzzle), by, age, id }]; `F.missiles` [{ p, d (unit direction), v, age, by, at, eta, snag }].
- `F.me`, `F.foe`: fighters. `p`, `v`, `quad`, `flight` (js/fly/flight.js; `flight.pose` is where to draw it, `flight.state` 'hang', 'fly', 'tumble', 'lost'), `r` (radius), `hull` 0..100, `parts` { prop: [rear right, front right, rear left, front left], video, battery, gun } each 1..0, `heat` 0..1, `jam` seconds shut, `firing`, `charge` 0..1 (the rival's eye), `aim` and `gun` (unit directions: where it points, where the guns have swivelled to), `lead` (unit direction to shoot at), `track` (on target), `off` (degrees off), `sees`, `dist`, `lock` 0..1, `locked`, `missiles`, `threat` (the missile that will reach it first, or null), `exit` (the window to run for: { c, n, r, u, hw, hh, level }), `guard` seconds safe, `out` (shot down), `score`, `shots`, `hits`, `dodged`, `shaken`.
- `flight.left`: metres to the edge of the area, negative beyond it; `flight.high`: the edge is the ceiling; `flight.signal` 0..1 from the edge to where the video is gone, EDGE metres on. `PLAY` (js/const.js): the area's radius, round the middle of the world.

**Events**, `F.on(e)`, passed to `event(e)` of fx, noises and display. `e.is`, mostly with `who` (a fighter):
begin; count { n }; go; round { b }; strike { p, d, mat 'wood', 'stone', 'ground', 'snow' or 'ice' } (a round on something, `Fight.struck`); knock { v, mat, p } (the rival touches something); hurt { by, p, n, part, how 'gun' or 'missile' }; shield { p } (hit while safe); jam, cool (guns too hot, ready again); locking, locked, unlocked; launch { m }; shaken { m, w }; boom { m, p, why 'hit', 'wood', 'window', 'spent' }; supply { w, got: ['cool', 'missile', 'hull', a part] }; crash { why }; down { by, how 'gun', 'missile', 'prop', 'crash' }; back; over (who won).

**Budget** for everything a fight adds, on this laptop: 1.2 ms of GPU, 1.5 ms of JavaScript a frame, no garbage in the steady state, no hitch at the first shot or burst (make and draw everything once while loading).

## The river (long range), step 2: Cruise
Plan: `LONG-RANGE.md`. Studies and prototypes: `lab/long-range/` (`studies.md` has the measurements). Built 2026-12-24: one endless river you can fly as **Cruise**. No storm or characters yet, but nothing here may stand in their way.
The round jungle and the dogfight stay exactly as they are: same picture, same hash from `tools/test-grow.mjs`, same results from `tools/test-fly.mjs` and `tools/test-fight.mjs`.

**Places are numbers in true metres everywhere in JavaScript**, however far out (y up, you fly towards -z along `x = mid(z)`; piece k holds z from -(k+1)*60 to -k*60). Only the card gets small numbers: positions relative to a piece, and a render origin that moves in steps of 256 m.

**Files**
| Part | Files |
|---|---|
| grow | js/grow/country.js (the plan: course, ways, gaps, trees; all tuning numbers at its top), piece.js (grows and packs one piece), river.js (the page's side), river-worker.js, hash.js; js/fly/patches.js (its solids). Trees, windows, vines, skin, plants, light and land are shared with the round jungle |
| draw | js/render/rolling.js (pieces in fixed slots on the card), sunroll.js (sun map, openness and sunny volume as wrapping windows), pack.js (plants, packed in the worker). Light and mist shaders are compiled for one world at a time (`ROUND` or `RIVER`, js/render/glsl.js) |
| fly | js/fly/bounds.js (where you may fly), craft-spec.js `CRUISER`, `upriver()` in flight.js, `Riverline` and `Cruiser` (the robot) in course.js, `travel()` in js/game.js (from one world to the other) |

**The river on the page**, `import { River } from './grow/river.js'`; it can be used wherever a jungle `J` can:
- `const R = new River({ seed, meshes, surfaces, worker })`; `await R.begin(k = 0, onProgress)`: resolves when pieces k-1 to k+4 stand (about 7 s); the others come one by one with a rest between, as several in a row cost frames. `worker: false` grows in this thread (Node, tests). `R.end()` stops the worker.
- `R.follow(p, v)` once a frame, `p` true place, `v` speed: asks for pieces ahead of where you are going and drops those far behind. At most one piece is taken in a frame; it makes no garbage when nothing arrives. Keeps 4 ahead (the way you fly) and 3 behind.
- `R.on = { add(piece), drop(k) }`. `R.pieces`: a Map from k to the piece. `R.ready(z)`: is the piece there.
- As a jungle: `spawn { p, yaw }`, `height(x, z)` (true everywhere, also where no piece stands), `waterY` 0, `top` (the ceiling), `solids` (below), `windows` (those of the standing pieces, true places, each with a lasting `id`; the array is refilled in place and `R.changed` counts up), `ways` (`R.way(s)`: points of strand s, 0 easy and 1 harder, of the standing pieces in flying order, true places).
- `mid(z)`, `side(x, z)`: metres from the middle line. `REACH` 52: solid and full detail to there. Scenery to 150 m each side.
- `R.solids` answers `near(x, y, z, R, out)`, `ray(...)` and the rest exactly as `Solids` in js/fly/collide.js does, from typed arrays of the pieces around the question. The objects it hands out are its own and used again; they hold until the next call.

**A piece**, as the worker sends it (all big arrays transferred): `{ k, o: [x, z], ground: { n, m, step, h, mix }, bark: { buf, idx, cells }, plants, sky, solids, windows, ways, low, high, stats }`. Everything in ground, bark, plants and solids is relative to `o` (true place = o + number); windows and ways are true places. `plants` is what `packPlants(items, meshes, o)` of js/render/pack.js returns: that function belongs to draw, runs in the worker (no DOM, no three.js), and takes the grower's `items` (name > Float32Array, 10 numbers each, true places). sky: the openness grid of the piece, 2 m cells lined up with multiples of 2 m, 128 columns' worth is wrapped on the card.

**The stage**
- `await stage.setRiver(R, onProgress)` instead of `setWorld(J)`: loads what stands, then listens to `R.on`. `setWorld(J)` afterwards brings the round jungle back. Either way the other one's memory on the card is given back.
- `const O = stage.follow(x, z)` once a frame before the camera is placed: `O = [ox, oz]`, multiples of 256 (0, 0 for the round jungle). Everything handed to the stage (camera, guests, flashes, sparks, `project`) is then true place minus O. A move of the origin must not show.
- `render()` uploads at most 1 MB a frame, redraws at most one tile of the sun map a frame, and draws a piece only when all of it is there. `stage.river.ready(z)`.
- `uEdge.x = 0` means no mirror: `fold()` returns its argument.

**The flight**
- The bounds move out of js/fly/flight.js into an object the mode supplies: `flight.bounds = { left(p), high, signal(p), spotOk(p), push(p, v, out) }`; js/fly/bounds.js has `round(J)` (today's rules, to the last digit) and `river(R)`: past 38 m from the middle line air pushes you back gently, stronger to 50 m; the ceiling is `R.top`, soft in the same way; no signal loss in Cruise.
- `new Flight(R, { spec: CRUISER.spec, ... })`: the 7-inch, a second entry in js/fly/craft-spec.js with the numbers of the craft study. The pack never empties in Cruise.
- Cruise: from the title and the pause menu, "Cruise the river". The display fades out after a few seconds and comes back while you pause or touch H. A crash hangs you at the last safe spot, as now. Gaps give the small note, no score. The furthest kilometre is kept with `store.js` as `river` { seed: k }, and Cruise goes on from there; "Start again" goes back to the beginning. A piece that fails to grow is tried once more with a fresh worker; if it fails again (`R.bad`) the river ends there and you are put back.

**Limits.** Room for one piece on the card (rolling.js): 320,000 corners, 1,400,000 indices, 16,384 plants, 1,009 ground points across, 4,096 bark and 4,096 plant cells; today's largest has about 191,000, 816,000, 9,300 and 669. One that is too big warns and loses what does not fit.
`R.height()` where no piece stands is right but slow (20 to 40 ms the first time in a piece): ask `R.ready(z)` first in anything that runs every frame.
A tree may know its neighbours only while it grows (`t.nb`, cleared in piece.js `wood()`): kept, they chain the whole river together in memory.
What a stretch of land is like comes from the seed and the place alone (js/grow/places.js, see "Places and light"), so the page and the worker know it without telling each other.

**Budget** on this laptop: 60 frames a second at 25 m/s, no frame over 33 ms, main thread under 4 ms, the worker under half a core, card memory under 2.5 GB and flat over 20 km.

## The journey (long range), step 3
Built 2026-12-24. The same river with masts to light, a link that breaks up, a pack that empties, camps, and a place that is remembered. One evening's end is the next evening's start. Rules and numbers: `TUNE` in js/journey/journey.js.

| Part | Files |
|---|---|
| where masts and camps stand | js/grow/country.js: `LEG` (pieces from mast to mast), `STAGE` (masts from camp to camp), `CAMP`, `post(k)`, `mastTree(k)`, `level(z)`; js/grow/piece.js `stand()`: what of them one can hit, and `DECK`, `CRATES`, `TARP` |
| the rules | js/journey/journey.js `Journey` (no picture, runs in Node), js/journey/link.js `link(p, aerial, H)` in decibels; js/fly/flight.js `upstream()`; js/fly/course.js `Traveller` (the robot) |
| what is seen and heard | js/journey/posts.js (lamps, box, deck: guests of the stage), snow in js/render/post.js (`fx.snow`), `_trip` in js/hud.js, `trip` in js/fight/display.js, `beacon`, `linking`, `mast`, `pack`, `low` in js/sound.js |
| the page | js/game.js: `trip` (the Journey or null), `TRIP` (what happens when), `along`, `home`, `onwards`; saved under `trip` in localStorage, by river seed; `bed` is the river one has |

- A piece carries `piece.post`: null, or `{ k, m, camp, pole, p (the lamp), out (from the trunk to the way), foot, top (the aerial), R, cable, pad: { p, f (up the river), side } }`, true metres. Mast m is in piece m * LEG; m % STAGE === 0 is a camp, mast 0 the first one. At most one stands on the river at a time, so posts.js has one of each and moves it.
- `mastTree` plants a giant for the lamp before the other trees, like those of the gaps, at least 8 m from a gap. If there is no room for one the lamp stands on a pole (never seen so far).
- At a camp the easy way comes down low, there is no gap within 20 m, no tree within 7.5 m, the ground is cut level, and the sun falls on the deck.
- **Marks:** where a crash puts you back is the easy way every third piece from a mast on (180 m), never just before a gap, with the charge you had there. More than three pieces back the river no longer stands.
- **The link** is asked of the two nearest lit masts. `Country.bare` is the ground without the stream, quick enough for 28 looks a frame. The snow is held at 0.4 from 30 to 14 m before a gap.
- **After the last camp** (`J.free`) there is no link, pack or goal. The river goes on.
- `node tools/test-journey.mjs [--long] [--seed 7]` checks all of it. A river may only go into `RIVERS` (js/game.js) after it passed with `--long`.
- `view.html?river=1&k=12` with `--do "MAST(1, back, side, up)"` takes a picture at a mast or camp; `LIT = false` before it lets the lamp blink.

## Places and light (long range), step 4
Built 2026-12-24/25. Every 210 to 320 m of river is a place of its own, with 48 to 74 m of quiet water between, and the light goes through a day from the first camp to the last. The best places are arenas for the dogfight.

| Part | Files |
|---|---|
| which place where | js/grow/places.js: `stretch(seed, metres)` (name, from, to, mid), `share(place, metres)` (0..1, how much of it), `PLACES` (what each changes in the land, gaps and trees). Seven, never the same twice running: flooded, gorge, hall, thicket, clearing, fallen, figs |
| how it is grown | js/grow/country.js `mood(z)` mixes a place into the usual numbers; `rock()` (a gorge's walls), `glade()` (a clearing), gaps of make `hollow` (P.hollow in windows.js: a fallen giant one flies through); `growSlings` in vines.js (lianas across a gorge) |
| rock | `rock_face_03` and `mossy_rock` (Poly Haven, CC0), layers 6 and 7; `wall()` and `steep` in `groundFS` (forest-glsl.js): laid on from the side wherever the ground is steep. Compiled with `RIVER` or `ROCK` only, so today's round jungle doesn't pay for it |
| light | js/render/lights.js: `LIGHTS` (morning, mist, storm, gold, moon, and winter for the snow arena only: what each changes in `LOOK`), `hour(metres)` (one light every 5,184 m, the last 40% of it sliding into the next), `breathe` (each place's own air), `Lightning`. Rain is drawn after the smoothing and the motion blur (`rainVS` in air.js), which would wipe it away |
| sound | `rain`, `night`, `thunder()` in js/sound.js: crickets and frogs by night, hardly a bird in the rain |
| arenas | js/grow/arenas.js: name, light and what is different (six: jungle, flooded, gorge, snow, ruins, hall); `growJungle({ arena })`, `Land.other`, `Land.rock` (rock wherever there is no stream and no easy or middle route: a net of canyons), `Land.deck` (ground or water). Row `arena` in js/game.js, on the title and after a fight too |

- **`arena: 'jungle'` is the round jungle as it always was**, to the same hash. Whatever is changed for the others must leave every random draw of it alone: `node tools/test-grow.mjs` has to end on feb0164b (21708fc until 2026-12-26, when the gaps were grown from real limbs; e05b190f until the loose logs were laid on the ground, 2026-12-27).
- `node tools/test-grow.mjs --arena gorge`, `node tools/test-fly.mjs game --arena gorge` and `node tools/test-fight.mjs --arena gorge` check the others (any name in `ARENAS`; a wrong one is said and ends the test). The rivals were tuned in the jungle; elsewhere the test lets a fight lean a little further. Two of its checks look at the one worst of 216 fights and so fail now and then by luck, with the old gaps too: "longest without contact" (the scripted beginner parks somewhere) and "highest over the ground" (in the gorge one of the places where a rival comes back is 24 m up; in the flooded arena and the hall one fight in 216 went 0.1 to 0.7 m over the limit since the gaps were changed, none before). Fly others before blaming a change: `--from 25`.
- Pictures: `view.html?q=high&arena=flooded` (in its own light), `&light=storm` or `LIGHT('moon')` in a `--do` for any light anywhere, `&light=day` for what it is so far up the river.
- A new place: numbers in `PLACES`, its air in `AIR` (lights.js), then `test-river --long` and `test-journey --long` for every seed in `RIVERS`, because the whole river after the change is another.

## The run before the storm (long range), step 5
Built 2026-12-24/25. A river of its own with one way through it, gaps close together that get tighter, and a storm that comes up behind. One number: how far you came. Numbers of the river: `RUN` and `tight(m)` in js/grow/country.js; of the storm: `TUNE` in js/run/run.js.

| Part | Files |
|---|---|
| its river | `new Country(seed, { run: true })`, `new Grower({ run })`, `new River({ run })`: one way instead of two, a gap every 32 m, no masts, no camps; `River.rewind()` goes back to the first pieces, which are kept |
| the rules | js/run/run.js `Run` (no picture, runs in Node), `runner(R)` (the five-inch for it: 12 m/s in Easy), `STORMS` (the seeds of the three rivers) |
| the ghost | `Run.keep()` (what is saved: the path every tenth of a second, as steps in centimetres), `Run.ghost(o, t)`; js/run/ghost.js draws it with sparks |
| what is seen | `race()` in js/fight/display.js (hoops, the bar), `_race` in js/hud.js (distance, best, ghost), page `ran` in js/fly/menu.js; the light goes from gold to storm in `sky()` in js/game.js, `Lightning.strike()` for a gap left out |
| the page | js/game.js: `race` (the Run or null), `CHASE` (what happens when), `chase`, `rewind`, row `storm`; saved under `runs` (by seed) and `storm` |

- **Openings come out about 0.75 m wider than planned** (`SPARE`; nothing is planned under `LEAST`; `snug` in windows.js makes the storm choose formations that come out that much wider, and keeps the thin lianas `AWAY` from the planned opening): limbs and roots are laid round the planned one with some air. `tight(m)` is what one gets, not what is planned.
- **The way's air is at least 0.6 m to every side** also before the tightest gap, or a root of the last gap ends up in it.
- **One gap that comes out much tighter than wished stops everyone there, whatever their skill.** Until `snug` looked at both sides, 30 of the 156 gaps of storm 12 were over 0.3 m too tight (24 with the old gaps, 6 now), and two of them in a row (1.09 m, wished 1.48) ended master and good pilot alike at 2.25 km. The gap checks do not see that (they look at the middle size of every 600 m, and fail when that is 0.35 m off: too wide a band fails there); only the robots do, so a change to the gaps needs `test-run --long` to its end.
- `node tools/test-run.mjs [--long] [--seed 5] [--far 60] [--runs 6]`: gaps, spacing, sizes, room; then robots with a wandering hand, from master to beginner: the better one flies, the further one comes. A storm may only go into `STORMS` after it passed.
- `index.html?auto=run` starts it at once; `GAME.robot(11)` flies it.

## Snow and ruins
Built 2026-12-28. Greg asked for a snow environment and for free-style windows and routes round ruins: ancient temple stone, abandoned modern concrete, an old bridge over the stream. Arenas first: `snow` (Winter wood: snow, ice, the concrete shell of a works) and `ruins` (The lost temple, in the mist). Nothing is copied from a real site, a film or a game: the stonework is grown from numbers.

| Part | Files |
|---|---|
| the stonework | js/grow/ruins.js: `Ruins` (`claim` takes its sites and the route gaps that become stone before the trees are planted, `level` flattens the ground under them, `lay` plans, `build` makes bark and solids). `SITES`: temple: hall, colonnade, terrace, tower; works: shell, pipes, ruin. `MAKES`: which route gaps are a bridge's arch, a gate or a door. A wall or floor is a slab cut by marching squares on a grid of 0.34 m; `block` (boxes), `drum` (columns, pipes), `root` (fig roots over the walls), `tint` (what lies on stone) |
| snow and ice, seen | `WINTER` (uWeather.z) in js/render/glsl.js; programs compiled with `SNOW` only for a world in winter (`Stage.lit`), so no other world pays; snow on ground, bark and leaves in forest-glsl.js, the ice in light.js, falling flakes in air.js (`LOOK.flakes`, uWeather.w), light `winter` in lights.js |
| surfaces | `snow_02` (layer 8), `large_sandstone_blocks_01` (9), `concrete_layers_02` (10), Poly Haven, CC0; the temple's rubble is `mossy_rock` (7), the works' bridge `rock_face_03` (6): `LOOK` in ruins.js |
| flying | `under(x, z)` in the Quad's world (js/fly/flight.js gives it in winter only): what the floor is made of, 'snow' or 'ice'. `BOUNCE` in physics.js: stone, snow (swallows a bounce), ice (slides). `quad.knockMat`: what the last hard knock was on. No water crash when `J.winter` (`_trouble`) |
| sound | `sound.winter` 0..1, set in `sky()` in js/game.js beside rain and night: no insects, frogs or drips, a rare bird (`COLD`), the stream nearly silent, a wind with gusts (`_gale`, made when the first winter world is entered), the quad a little crisper. `hit(v, 'stone' / 'ice' / 'snow')`: a hard knock with grit, the same with a ring, a soft crump |
| the fight | `Fight.struck(p)` names what a round hit, the strike event carries it as `mat`. js/fight/fx.js: `face()` (ice, snow, stone, leafy, wood, ground), `stony()`, grey dust and chips off stone, white puffs off snow, a burst throws snow where it would throw earth and leaves. js/fight/noises.js: samples `stone` and `crump` |
| the words | `place()` and `grown()` in js/game.js: "The winter wood to yourself", "Growing the lost temple" (the arena's name, its first letter small where it follows another word) |

The contract:

- `J.winter` (0 or 1) is the world, not the light: snow lies and the stream is ice. `J.height` stays the bed and `J.waterY` stays 0, the level of the ice; `J.solids.ground` is then `Land.deck` = max(bed, waterY), so a quad lies on the ice and the rival's map stands on it.
- Masonry is bark geometry: entries of `J.bark` with `surf` 6, 7, 9 or 10, uv in metres, col = [R occlusion, G moss or what lies on top, B wet streaks, A 0 (stone does not sway)].
- Stone solids carry `{ mat: 'stone', what: 'ruins' }`.
- An opening in stone is an ordinary window: `{ c, n, w, h, kind: 'stone', level, route, make, ring, R }`. `route` -1 is free-style: on no route, it counts whenever it is threaded. The winter wood has 51 windows (27 of stone, 12 free-style), the lost temple 56 (32 of stone, 17 free-style).
- `J.stats.stone` (only where there are ruins): tris, hard, boxes, blocks, roots, and `opens`, the points tools/test-grow.mjs holds free.

Traps:

- **"snow" on `stage.fx`, the lens and the journey is video static**, and was long before there was weather. Weather is `winter` (it lies) and `flakes` (it falls). Never reuse the word.
- **`J.height` is the bed under the ice.** Whatever stands, lands or bursts on the floor in winter has to ask max(height, waterY) (`Land.deck`, `solids.ground`, `Fight.room`, the height on the display, `burst()` in fx.js). test-fly's "frames under the ground" and its two landings on ice (set down, and dropped from 0.9 m) hold the flight to it; it leaves "water loses the video" out there and says so.
- **The jungle must not notice**: `under` is null outside winter, so `_hit` names the floor 'ground' as always; `Ruins` has its own `rng(seed, 'ruins')` and is only made where an arena has `ruins`; the `SNOW` programs are others. `node tools/test-grow.mjs` on feb0164b and `node tools/test-fly.mjs` with the numbers it always had are the proof.
- **What one sees of stone is what one hits**: cells of a slab wholly of stone are boxes, cut cells are their own triangles in the solids, and test-grow samples 5,000 points on the drawn stone and every opening's rim (0 off, 0 shut). A drum that is a column must stand upright (`cyl`); a pipe is hit by its skin.
- `DAY` in lights.js is the river's five lights by name, not `Object.keys(LIGHTS)`: winter is no hour of the journey.
- A round's `mat` comes from the stone solids within 0.15 m of where it stopped (`struck`): on a root that lies on a wall it may say stone. Only dust and noise hang on it.
- The rival was not tuned for either arena and no fights were flown in them when they were built (the map and 120 of 120 ways round are checked: `node tools/test-fight.mjs nav --arena snow`). Fly the 216 before trusting a rival there: `node tools/test-fight.mjs --arena snow`.
- The winter sounds were judged by their numbers, not yet by ear.
## Conifers
Built 2026-12-28, for the winter wood (Greg: "Should we look at getting some conifers involved?"). Firs and pines are trees of the plan like any other, with `t.conifer` 'fir' or 'pine'.

| Part | Files |
|---|---|
| the needles | tools/bake_needles.py, run by bake.py at its end or by itself; it ADDS group and species `needle` behind everything else in assets/ and moves no mesh that is there. Scans `fir_sapling` and `pine_sapling_small` (Poly Haven, CC0; every needle is geometry there). Side shoots are found by what touches what and photographed; shoots are laid into fronds (`frond`), those photographed again; `bough` builds boughs of fronds, `young` whole young trees. Meshes: `fir_a..c`, `pine_a`, `pine_b` (a bough along +y, upper side +z, 1.8 to 2.9 m), `firlet_a`, `firlet_b`, `pinelet_a` (a young tree on its foot, 3 to 5.4 m) |
| the plan | `conifers: 0.7` in ARENAS.snow. At the end of `makePlan`, with random numbers of its own (`rng(seed, 'conifers')`, so the plan before it stays as it was), `conifer(t, r)` (js/grow/conifers.js) turns about two giants in three, and most middle trees and poles, of those no window hangs on: straight, no fins, `taper`, its own height, `hb` (where the crown begins) and `crown`. One whose straight trunk would stand in a route's air stays what it was |
| growing | `growConifer(G, t, r)` in js/grow/conifers.js, called by `Grove.tree`. Trunk by `skin.trunk` to where a young tree (`firlet`, `pinelet`) is set on as its top; a fir's whorls of boughs, long ones on real limbs (`skin.tube`, hard); a pine's rising limbs with boughs round their ends; stubs and dead sticks below the crown of a tall one. A pole under 6.6 m is one piece and a capsule. Needs of G only `skin`, `keep`, `leaves`, `at(t, y)` and maybe `stone(x, z)`: so the river's pieces call it too (see "firs and pines" in "Snow and ruins on the river") |
| needles as leaves | each bough is an entry of `grove.leaves` like a tuft, with `needle` (the piece), `len` (metres), `up`, `tint`, `occ`: the sun map, the sky grid and the shafts count it. `Garden.canopy` sets it out with `aim(d, up)` (js/grow/num.js) and puts a soft sphere (`mat: 'leaf'`) in boughs over 1.5 m near the routes. The `leafy` thinning of a winter wood leaves needles alone |
| drawing | js/render/pack.js `kind()`: `needle` is drawn as far as `canopy` and not thinned. The plant shader's winter lays the snow by which way a face looks: no change was needed |

Winter wood, seed 7: 34 of 74 giants, 146 of 180 middle trees and 568 of 650 poles are conifers; 21,400 boughs; bark 745,000 triangles (923,000 before); `view.html?q=high&arena=snow` BENCH 13.0 ms (13.1 before).

Traps:

- **bake.py writes assets.json from scratch**: the needles are only there because it calls `bake_needles.main()` after `save`. bake_needles finds its own meshes by their group and takes them off the end before it adds them again; they must stay last, or every mesh after them moves and the jungle's hash with it.
- **The atlas is nearly full** (2048 squared: 12 shoots, 4 fronds, the far pictures of 8 pieces; `Atlas.put` stops the bake when it overflows). A new piece needs smaller far pictures (`most` in `far_tree`) or a second species.
- **`aim`'s quaternion**: get a sign wrong and every bough stands on its edge, snow on none of them. The check is in the picture: boughs lie flat and are white on top.
- A limb's tube ends `open` inside its bough: a closed tip that points down has its normal up, and test-grow's "skins look outwards" counts it.
- More sun reaches the ground than in a leaf wood (39% here): test-grow allows a winter world 42%.

## The gaps, grown from real limbs
Built 2026-12-26. Greg: the gaps "tend to end up looking a lot alike". They did because every one began as an ellipse and its limbs were pushed onto the rim and smoothed there. Now a gap is what crossing wood leaves open.

| Part | Files |
|---|---|
| the shapes | js/grow/limbs.js: 48 great limbs with their side branches, as lines, out of TreeGen (https://github.com/SamG-Coder/ProcThreeTree, MIT). Made by `node tools/bake-limbs.mjs path/to/ProcThreeTree`, never by hand. The game needs neither TreeGen nor its newer three.js |
| laying them down | js/grow/boughs.js: `limb` (a real one, whole), `settle` (moved aside where it is in the way, side branches that reach in broken off), `crooked` and `stiff` (lines with the crooks of a real limb, straight runs between corners), `aside` (keeps a line out of the opening without winding it round), `outline` and `rate` |
| the formations | js/grow/windows.js: `best(W, n, make)` tries n in numbers only and grows the best: framed, close, uneven, and in the round jungles unlike the others (`seen`). `W.deal` says which formation it is to be, by the golden ratio, so neighbours differ; on the river that alone does it, as a piece may know nothing of the others. limb: four, fork: three, vine: four; arch: three, dealt but not chosen among |

- Where the gaps are, how big they are planned and which way they face is as before; only in the storm are they planned a little smaller (`SPARE`, `LEAST` in country.js), because they come out wider. What is left open must still pass `measure()`.
- Likeness, over seeds 7, 1, 2, 3 (mean distance of a gap's outline to that of its nearest twin): fork 0.09 to 0.24, arch 0.11 to 0.22, limb 0.36 to 0.56, vine 0.47 to 0.51.
- **Thick wood must not turn tighter than it is thick** (`hard` in boughs.js, `folds` in windows.js): its bark folds into itself at the elbow. Candidates that do are taken only if there is nothing else; an arch tries other crooks (`supple`).
- **The air of the ways (`keep.d`) is known on a grid of 1 m, too coarse for a tight gap**: right in the middle of one 1.25 m wide it says one is outside. What grows near a gap is checked against the opening itself (`aside`, `settle`, `blocks`). Without that a stilt root stood in a gap of storm 23.
- `lean`, `span`, `fig` and `hollow` are made as before (`span`'s two side limbs crook like the others).

## Snow and ruins on the river
Built 2026-12-28 (Greg: bring the snow and the ruins of the arenas to the endless river). Up the river one now meets stone bridges and aqueducts, lost temples, and from about 16 km a snow country with firs, a frozen stream and abandoned works. The round arenas grow exactly as before (their hashes are in "Snow and ruins" above), and so do the first 720 m of every river.

| Part | Files |
|---|---|
| the climate | js/grow/climate.js: pure sums of s, the metres up the river (-z). `cold(s, run)` 0 jungle to 1 winter, `iced(s, run)` (cold over 0.5: the ONE line that says the water is ice and the ground snow, for grower, flight and shader alike), `firs`, `snowline` (the far ridges whiten from the top down, from 9 km before the snow), `band`. `YEAR` 25,920 m is the journey's length, so winter comes in the same lights each time: snow comes over `CLIMB` 15,840 to 17,280 m, goes over `THAW` 26,400 to 27,840 m, ice from 16,560 to 27,120 m, firs from `FIRS` 14,400 m. The river of the run before the storm is never cold (`run`). The water stays level at 0 everywhere: "the land rises into snow" is told by the climate alone |
| who asks | `Country.cold(z)`, `River.cold(z)`; `piece.cold` (at the piece's middle: the picture needs it before a pixel is drawn); `River.under(x, z)`: 'ice' or 'snow' where iced, otherwise undefined (js/fly/physics.js then says 'ground'); where iced `R.solids.ground` is `max(height, waterY)`, so one lands on the ice. `R.height` stays the bed, everywhere |
| what people built | js/grow/places.js `built()`: from the second seven places on, one place in seven is a `temple`, and where the water is ice what would be figs or a flooded wood is a `works`. Their own random numbers, so the deal of places is as it was. js/grow/country.js: `stoned()` (is this gap of stone: gate, door, bridge, pipe; sizes in `STONE`), `mason()` (does it fit there; otherwise wood as ever), `spans(m)` (a bridge on three legs in five from mast 1 on, one in three of them an aqueduct across the valley floor), `sites(k)` and `plot(p)` (the buildings beside the easy way: `BUILT`), `built(x, z)` (no tree stands there) |
| building it | js/grow/mason.js (the Mason: slabs by marching squares, blocks, drums; shared with the round arenas' js/grow/ruins.js) and js/grow/remains.js (one `Remains` per gap or site, with random numbers of its own, on the ground as it lies: a building stands on its own plinth). `new Remains(C, key, kind).gap(W)` or `.site(s)`, `.settle()`, `.build({ skin, solids, grove })`. `GROW` 0.07: stone openings are built that much wider, and then measure as planned |
| free-style openings | the doors, windows and bays of the buildings: windows with `route: -1`, `kind: 'stone'`, `id = 1e6 + k * 16 + n`. They chime and count as flown; they are never due and never missed (js/run/run.js `look()`, js/fly/flight.js `_list`) |
| solids | a piece's pack (js/grow/piece.js → js/fly/patches.js) has a kind byte: shape `t` (0 box, 3 cylinder, with the capsules and triangles of before) `| 8` leaf `| 16` stone; `mat` comes out 'leaf', 'stone' or 'hard'. Cells of a wall that are wholly stone are boxes right through; cells its outline cuts are the triangles that are drawn. js/fly/collide.js `bounds` and the one-solid ray serve both grids |
| the picture | `FROST(place, noise)` in js/render/glsl.js: every pixel works out `gCold` (the climate where it lies) and `gFrost` (what lies there: patches that grow until they meet); ground, bark, plants, far view and sky use it (js/render/forest-glsl.js, light.js, far.js). `chill(look, c)` in js/render/lights.js takes the light of the hour towards winter's |
| the game | js/game.js `sky()`: `c = R.cold(eye z)` goes into `chill()` and `sound.winter` (never in the run). js/sound.js makes the winter wind the first time `winter > 0` and gives the cold birds `winter` of the calls. js/fly/flight.js: no water crash where `under()` says something. js/fight/fx.js `knock(p, n, v, mat)`: grit and dust off stone, a white puff off snow and ice (only up the river; `fx.O` is the stage's origin, and the dust is dropped when that moves) |
| Cruise in the snow | a way to play of its own (`snow` in `WAYS`, `?auto=snow`): Cruise, begun at piece `SNOW` (276, kilometre 16.6: the middle of `CLIMB`, where the water turns to ice), or six pieces before it if that one will not grow, never at the beginning (`upwards(true)`). `visit` is true while it lasts, and `keeps()` is then false, as with `?from=`: the furthest kilometre of the real Cruise is neither written nor set back by "Start again", which here goes back to where the snow begins. `there('snow')` and `there('cruise')` tell the two apart, so each is offered from the other |
| firs and pines | `Country.cone(x, z)`: is the tree that stands there one (a hash under `firs(z)`; the giants by the ways stay leaf trees). A piece has room for 16,384 plants and a wood of firs is all boughs, so `BOUGHS` (country.js) says how many a giant, a middle tree and a pole carry at most, `far` (0.6) of it where one does not fly, and `room`: boughs to a piece, 4,600 in the jungle to 8,600 in full winter. `Country.boughs(k, trees)` hands each conifer its `t.most`: what it wishes, and less for all alike where together they want more than the room (never under 4); js/grow/conifers.js then sets its whorls further apart (`lean`, `full`) |
| firs far off | `piece.cones`: one byte for each of `piece.crowns`, 1 a fir or a pine; `Wide.cones(k)` the same for the guessed crowns. far.js `looks()` adds 8 to such a crown's flag (1 and 2: which picture, 4: a guess), and `crownVS` draws it as a cone by sums, upright, with no picture. The blanket has a second square for them: `Far.pattern()` makes `tileA/B` (21 x 21 crowns from the pictures) and `coneA/B` (44 x 44 spires, `spireFS`: 2.6 m down for every metre out, a ragged hem) with the same `tile()`, and `firsAt()` (`FIRS`: the climate's firs from the band in `uSnow`, in patches) mixes the two in height and in colour |
| the pages after a fight and a run | js/fly/menu.js `WAYS` (the same six as in js/game.js, in the title's order; their names are the labels of the game's rows) and `others(not)`: under its own rows each page lists every other way to play, with the row's `hint`. A new way: both lists, and a row with `when` and `hint` |

Saved state:

- **A best run before the storm carries `v`** (`WORLD` in js/run/run.js, now 2; count it up whenever the storm rivers grow differently). `ghost()` flies no path of another world: it would go through stone. The distance still stands as the one to beat (Greg, 2026-12-28).
- **The journey's lit masts** are saved with the place of their aerial. `Journey.look()` now sets each from the mast that stands, since the land may have been grown differently since it was saved.
- `?auto=cruise&from=17` (kilometres) starts Cruise there and keeps nothing in the browser's drawer.

Numbers (seed 7, 2026-12-28): 75 of the first 440 pieces have stone. Pieces 48 to 61 (a temple): 15 stone gaps, 30,000 triangles of stone, the most in one piece 14,400 corners, 20,600 triangles, 8,800 solids. Pieces 278 to 291 (a temple and a works on the ice): 35 stone gaps, 73,000 triangles, the most in one piece 19,000 corners, 26,000 triangles, 9,500 solids. A question to the solids on the way costs what it did (1.5 us).

Traps:

- **The plan's budget of 400 stone solids to a piece does not hold and cannot**: every drawn triangle of a cell the outline cuts is a solid, or what one sees is not what one hits. A building is thousands. tools/test-river.mjs tells the number and judges corners (24,000) and triangles (36,000) only.
- **A gap of stone is as wide as planned, but may be higher**: a gate goes down to the ground and a bridge to the water. The test asks width to 0.1 m and "no lower".
- **Not every piece of a temple has stone, and not every stretch has a temple**: `--stone` makes test-river fail where there is none. Seed 7: `--first 48` and `--first 278` have, `--first 288` has not.
- **`River.under()` returning undefined must mean ground**, not "no floor": physics.js reads it with `||`.
- **Things handed to the stage up the river are true place minus the origin O**, which moves in steps of 256 m: particles too (`fx.O`).
- The camps are masts 0, 12, 24, 36 (`STAGE` 12). `test-journey --from m` begins at any mast with a full pack, which only at a camp is what a player has.
- **The frosty programs are the river's alone.** Only `frosty()` takes them off, and it runs on the river: `setWorld` must (`cold`, `try`; `Rolling.close` for its own), or the arena after a winter river is drawn with them, with no edge and the wrong sun map (found in review, 2026-12-28).
- **A river begun in the snow** has no cold piece when `catchUp` calls `frostNow()`: none stands yet. So the trial frames are drawn at the end of `catchUp`, behind the loading page (15 pictures, about 40 ms), and the first picture one sees is winter. Worn at once without them, one frame in the first seconds was now and then 12 to 47 ms long. They do not count in `stage.n`, and `far.bake` photographs its crowns with the grain of frame 0: so a still is the same picture to the pixel whether they were drawn or not.
- **The far view needs leafy crowns to photograph** (`far.bake`), and a fir has none. It finds them because the giants by the ways stay leaf trees: 46 to 62 full crowns among the pieces that stand between 18 and 26 km (seed 7), where 7 are asked for.
- **Two stills of one place are the same picture only when drawn twice** (`snap()`, 40 frames, and again): the water mirrors the picture before, and the exposure is metered once, in the first frame after a cut. Drawn once, a still differs from the next in a few thousand pixels by 1 to 9 levels, all on the water.

## Pictures and timing
**How sharp the picture is drawn** (`govern` in js/render/stage.js, `GpuClock` in js/render/gl.js; found 2026-12-24): `stats.gpuMs` counts the time the card waits for the processor to send plants and ground. At a small picture that is most of it: it read 13 to 14 ms at 60% size with the card 42% busy (`nvidia-smi`), so the picture stayed soft for good, in Cruise after about 3 km. Renewing buffers and textures changed nothing. So the frame is timed in two parts, and the first counts for at most 0.8 of the second (`px`) as long as no frames come late. Since then 90 to 100% over 6 km of river at 60 fps, 97 to 100% in the dogfight, with the card at 85 °C.
`WAY='journey'` before `KM` in tools/fly-river.js flies the journey: 9.5 km past the first camp on 2026-12-24, 60 fps, one frame over 25 ms.

A fight, in pictures: `index.html?q=high` with `--do "GAME.start('fight'),GAME.robot(6,true),GAME.run(8)" /abs/a.png` (a robot flies you round the easy way and shoots when it can; `GAME.run(s)` flies on s seconds and draws).
`node tools/test-grow.mjs [--seed n]` (the jungle: triangles, gaps, clear routes, light on the ground) and `node tools/test-fly.mjs` (physics, a robot round the loop, crashes, water, ten minutes of random sticks). Seed 11 fails one check of the first (route 1, 0.70 m clear), and did before the gaps were changed; 7 is the game's.
`node tools/test-logs.mjs [--seed 7] [--first 0] [--count 40]` (the loose logs against the meshes that are drawn: solid where one sees wood and nowhere else, both ends on the ground; half a minute). A log's solid follows `WOOD` in js/grow/plants.js, measured from its mesh: a new or another mesh needs its own lines there, or it is not set out.

`node tools/test-river.mjs [--long] [--far 10]` (the river as it grows: joints, gaps, sight, solids, memory; under a minute, 4 minutes, 6 minutes) and `node --expose-gc tools/test-cruise.mjs [--long]` (a robot up it, 2 or 10 km at two speeds).
This laptop throttles, so every long test also runs in parts of under two minutes (2026-12-28); the whole list in order, with minutes, is in "The proofs" below.
- `node tools/test-climate.mjs`: the climate's sums, and that the land below the snow line is what it was (a few seconds).
- `test-river.mjs --first k --count n` (another stretch), `--prints file` (writes each piece's prints, or compares with a file that is there: how one shows that a stretch did not change), `--stone` (the stretch must have stonework). Its "quick enough for 25 m/s" is a matter of the clock and fails on a busy machine with nothing wrong.
- `test-cruise.mjs --km n --from k` (pieces), `--speed v` (only that one flight), `--no-trip` (only the edges: start, water or ice, range, windows). Where the river is frozen it asks that one lands on the ice instead of losing the video.
- `test-journey.mjs --link` (only the link, all three rivers), `--from m --masts n` (only the robot, from mast m).
- `test-run.mjs --from 0` (growing only), `--pilot n [--run i] --book file` (one robot, or one run of it, into a JSON), `--judge --book file` (no flying: the medians of what the book holds). Every flight is kept with `code`, a print of the text of js/grow, js/fly, js/run, js/const.js and the test itself: the judge counts only flights of the code as it is, so after any change there they are flown again.

**The proofs** after a change to what grows along the river, each under two minutes, in this order: `test-climate`; `test-grow` and its five `--arena`s (the hashes); `test-fly`; `test-river --first 5 --count 6 --prints <saved>` (nothing in the first pieces moved); `test-river`, then `--first 48 --count 14 --stone`, `--first 262 --count 14`, `--first 278 --count 14 --stone`; `test-far`; `test-run --from 0 --seed 5`, 12, 23; `test-journey --masts 3` and `--link`; `test-cruise --km 2 --from 262 --speed 14`, then `--speed 20`, then `--no-trip --from 290`; then the long ones: `test-journey --seed s --from m --masts 9` for m 0, 9, 18, 27 and s 7, 11, 3; `test-run --seed s --pilot n` for s 5, 12, 23 (robots 0 and 1 one `--run` at a time) and `--judge`; and `fly-river.js` from `index.html?from=15.5` across the snow line.
The river in the picture: `view.html?q=high&river=1&seed=7&k=0` with `--do "RIVER.still(1060, yaw, pitch, side, up)"` (metres up the river) or `--eval "RIVER.fly({ v: 25, secs: 60, from: 60 })"` (how smooth). The whole game up the river, kilometre by kilometre: `tools/fly-river.js`, whose first lines say how to run it.
Add `--window x,y` to the next one for a real full-screen window at that place on the desktop: the only true test of smoothness. It takes over Greg's screen, so look first whether the desktop is idle.
`node tools/shoot.mjs 'view.html?q=high' --do "WINDOW(0)" /abs/a.png --do "TOUR(0.3)" /abs/b.png --eval "BENCH()"`: a hidden Chrome on the NVIDIA card, own web server, one run at a time (it waits its turn). Look at the pictures with the Read tool and judge them as
a film-maker would, against "The look we want".
Blender 3.4 scripts need, before importing glTF: `import sys; sys.path.append('/usr/lib/python3/dist-packages'); import numpy; numpy.bool = bool`. Run with `optirun blender -b -P script.py`.

## Above the trees (long range), step 6
Built 2026-12-25. On the river one may climb to 118 m (`TOP` in js/grow/river.js; the run before the storm keeps 56) and sees forest to the horizon: real trees to 130 m (`uVolO.w`), then crowns as pictures to about 500 m, then one blanket of canopy over the land with its ridges to 5 km. On low quality the real trees end nearer and the pictures begin there.

| Part | Files |
|---|---|
| the far land | js/grow/wide.js `Wide(C)`: `land(x, z)` (the same land as country.js, plus ridges beyond 150 m), `crowns(k)` (where big trees will stand: about three quarters of those near the river are real ones later). All from the seed and the place alone; `node tools/test-far.mjs` checks it |
| the far picture | js/render/far.js: `Sheet` (land heights in textures that wrap), `Far`: `begin` and `bake` while loading (four of our trees from 64 sides each, and a 256 m square of canopy seen from above), `real(slot)` (a piece has arrived: its own crowns take the place of the guessed ones), `tend` (at most one row or strip a frame), `draw` |
| light and air | the `HIGH` variants of light.js and air.js (high up, nothing to do with picture quality): clouds, stars, sun or moon in the open sky, haze by distance. `stage.hi` goes from 0 at 34 m over the river to 1 at 48 m; at 0 the picture is the one there was. `haze` in js/render/lights.js: how far one sees in each light |

- **Two compiled versions.** Under the trees the old, quicker programs run; the `HIGH` ones only while `stage.hi` is over 0.
- **Far pixels are marked** by a roughness under .11 in the G-buffer: it holds how much sun they get, as the sun map does not reach them.
- **The blanket begins as a dark wall** where the real trees end (130 m from the eye, 150 m from the river). Without it one looks between their trunks and under it, into sky.
- **Its rings overlap.** Each coarser ring starts a few steps inside the finer one and ducks 9 m under it; cut exactly, there are holes of sky on the ridges.
- **Among the real trees it lies 9 m deeper** (`farVS`: nearer than the wall and within 145 m of the river). The land it knows is coarse, and at 3 m under it the blanket came up through the bed of a narrow stream: black on the ice.
- Pictures: `view.html?q=high&river=1&seed=7&k=20&light=gold` with `--do "RIVER.still(1290, 0, -8, 0, 62)"`: metres up the river, yaw, pitch, metres aside, metres up.
