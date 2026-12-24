# Canopy (working title): how it is made

A grown-up FPV dogfight game for Greg: a quadcopter in a photoreal jungle, flying through windows made by tree limbs. This first build is the **look test**: one patch of
jungle to fly through, no enemies yet. If it isn't beautiful and smooth, we change course.

Plain JavaScript modules and three.js r160 (`vendor/three.module.min.js`), WebGL2 only (no WebGPU on this laptop), no build step, no npm packages. The flight code comes from `~/sky-sticks`.
Run: `/usr/bin/python3 serve.py --open` (port 8794) starts Chrome on the NVIDIA card, on the screen with the highest refresh rate, and stops when the window is shut. How to play and what to change: `README.md`.
The next mode, long range, is planned in `LONG-RANGE.md` (not built yet; studies and prototypes in `lab/long-range/`).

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
{ surfaces: { forest_leaves_02: { size: 2.0 /* metres one repeat covers */, diff: 'surf/x_diff.jpg', nor: 'surf/x_nor.jpg', arh: 'surf/x_arh.jpg' }, ... },   // the six surfaces. nor: OpenGL normals. arh: R ambient occlusion, G roughness, B height
  species: { fern_02: { diff: 'plants/fern_02_diff.webp' /* RGBA, colour bled out under the cut-out edge, alpha scaled per mip not needed */, nor: '..._nor.webp', arh: '..._arh.webp' /* R AO, G roughness, B how much light comes through: 0 bark, 1 thin leaf */, leaf: true }, ... },
  meshes: { fern_02_a: { species: 'fern_02', group: 'fern', lo: [x,y,z], hi: [x,y,z], lods: [ { tris, dist /* use it from this many metres on, at scale 1 */, v: [first vertex, count], i: [first index, count] }, ... ] }, ... },
  bin: 'meshes.bin', layout: { pos: [byte offset], nor: [..], uv: [..], col: [..], idx: [..] },      // whole file: pos Float32 x3, nor Int8 x4 (normalised, w 0), uv Float32 x2, col Uint8 x4, idx Uint32 (indices count from the mesh's own first vertex)
  env: { file: 'env.bin', w: 512, h: 256 } }      // Float16 RGBA, equirectangular, linear light, row 0 at the top (straight up), u=0.5 looks along -z
```
`col`: R baked ambient occlusion inside the plant; G sway (0 at the root or stem, 255 at a leaf tip); B a random number per leaf or frond (to vary tint and sway); A spare (255).
A mesh stands on its origin, y up, real size in metres. Groups: `fern`, `broad` (anthurium, calathea, weed), `small` (sorrel, periwinkle, small weeds, small fern), `shrub` (shrub_03, shrub_04), `epi` (what grows on limbs: small ferns, anthurium, sorrel),
`rock`, `log`, `stick`, `canopy` (leafy branch ends made from the pachira and other leaves: a piece 1.5 to 3.5 m across, growing along +y from its origin, with real leaves near and few flat cards far), `drape` (hanging leafy vine ends, growing along -y).
Budget: under 45 MB on disk, under 1.2 GB on the card. The last LOD of every leafy mesh is under 24 triangles; the first under 2,500 (logs and rocks 6,000).

### grow → `growJungle({ seed, meshes /* assets.meshes, for sizes and groups */, density = 1 })` (js/grow/index.js)
```js
{ ground: { x0, z0, n, step, h: Float32Array(n*n) /* row by row, z then x: h[iz*n+ix] */, mix: Uint8Array(n*n*4) /* leaf litter, mud, moss, wet: 0..255 */ },
  height(x, z), waterY,                          // the stream: water lies wherever the ground is below waterY
  bark: [ { pos: Float32Array, nor: Float32Array, uv: Float32Array /* metres round, metres along */, col: Uint8Array /* x4: R occlusion (255 open), G moss, B wet or dark, A sway */, idx: Uint32Array, surf: 0..2 /* bark_brown_02, japanese_camphor_bark, bark_willow_02 */, lo, hi } ],      // trunks, buttress roots, limbs, vines: cut into cells about 24 m across for culling
  items: { 'fern_02_a': Float32Array, ... },     // per mesh name, 10 numbers each: x, y, z, qx, qy, qz, qw, scale, tint (-1..1, dry to lush), occlusion (0..1, 1 open)
  sky: { o: [x,y,z], step, n: [nx,ny,nz], v: Uint8Array },      // how much of the sky each point of the air sees through the leaves, 0..255, x fastest then y then z
  solids,                                        // a Solids (js/fly/collide.js) with everything a quad can hit, `mat` 'hard' for wood and rock, 'leaf' for soft things; solids.ground = height
  windows: [ { c: [x,y,z], n: [nx,ny,nz], w, h, kind: 'limb'|'root'|'vine'|'log'|'fork', level: 1..3 } ],      // the gap's middle, the way through, its clear width and height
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
begin; count { n }; go; round { b }; strike { p, d } (a round on wood); knock { v, mat, p } (the rival touches something); hurt { by, p, n, part, how 'gun' or 'missile' }; shield { p } (hit while safe); jam, cool (guns too hot, ready again); locking, locked, unlocked; launch { m }; shaken { m, w }; boom { m, p, why 'hit', 'wood', 'window', 'spent' }; supply { w, got: ['cool', 'missile', 'hull', a part] }; crash { why }; down { by, how 'gun', 'missile', 'prop', 'crash' }; back; over (who won).

**Budget** for everything a fight adds, on this laptop: 1.2 ms of GPU, 1.5 ms of JavaScript a frame, no garbage in the steady state, no hitch at the first shot or burst (make and draw everything once while loading).

## Pictures and timing
A fight, in pictures: `index.html?q=high` with `--do "GAME.start('fight'),GAME.robot(6,true),GAME.run(8)" /abs/a.png` (a robot flies you round the easy way and shoots when it can; `GAME.run(s)` flies on s seconds and draws).
`node tools/test-grow.mjs [--seed n]` (the jungle: triangles, gaps, clear routes, light on the ground) and `node tools/test-fly.mjs` (physics, a robot round the loop, crashes, water, ten minutes of random sticks). Seeds 1 and 11 each fail one check of the first; 7 is the game's.
Add `--window x,y` to the next one for a real full-screen window at that place on the desktop: the only true test of smoothness. It takes over Greg's screen, so look first whether the desktop is idle.
`node tools/shoot.mjs 'view.html?q=high' --do "WINDOW(0)" /abs/a.png --do "TOUR(0.3)" /abs/b.png --eval "BENCH()"`: a hidden Chrome on the NVIDIA card, own web server, one run at a time (it waits its turn). Look at the pictures with the Read tool and judge them as
a film-maker would, against "The look we want".
Blender 3.4 scripts need, before importing glTF: `import sys; sys.path.append('/usr/lib/python3/dist-packages'); import numpy; numpy.bool = bool`. Run with `optirun blender -b -P script.py`.
