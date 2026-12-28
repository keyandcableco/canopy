# Canopy

Fly an FPV quad through a jungle, through the gaps that limbs, roots and vines leave, fight a rival quad among the trees, or fly up a river that has no end: from camp to camp on one battery at a time, or just for the ride. It runs in Chrome on your own computer; nothing is uploaded anywhere.

![The title and the river](lab/long-range/pictures/cruise-2026-12-24.jpg)

Five ways to play: a dogfight against one rival, free flight in the same patch of jungle (or of snowed-in wood, or among the stones of a lost temple), the journey up the river, a run before a storm, and Cruise.

## Play

**In the browser: <https://keyandcableco.github.io/canopy/>.** It wants Chrome on a computer with a real graphics card (it was made on a GTX 970M). The first visit downloads about 50 MB.

**From a copy on your own computer:** download this folder, open a terminal in it, and run

```bash
python3 -m http.server 8794
```

then open <http://localhost:8794/>. On Windows it is `py -m http.server 8794`. Opening `index.html` by itself does not work.

**On Greg's Linux laptop**, open **Canopy** from the applications menu, or:

```bash
/usr/bin/python3 ~/canopy/serve.py --open
```

It opens full screen on the NVIDIA card, on whichever screen has the higher refresh rate. Loading takes about ten seconds. Closing the window (Alt+F4) stops everything.
`--intel` uses the Intel graphics instead: plainer and slower. On Linux, `serve.py` also takes the dead zone off a USB radio's sticks.

| | Keys | Game pad | Radio |
|---|---|---|---|
| Fly | WASD is the left stick, arrows the right | sticks | sticks |
| Pause and settings | Esc | Start | Esc on the keyboard |
| Camera: on the quad, or behind it | V | left face button | V |
| Flight mode: Easy, Angle, Manual | M | Select | M |
| Start again (free flight and the storm; in a fight it is in the menu) | R | top face button | C1 on the DJI controller, or R |
| Hide the display (in Cruise: call it back, then hide it) | H | | H |
| Fire the guns | Space | right trigger | by themselves |
| Send a missile | E | left trigger | C1 on the DJI controller, or by itself |
| Auto-lock on and off | L | L on the keyboard | L on the keyboard |

On the title, up and down choose between the dogfight, free flight, the journey, the storm, Cruise and Cruise in the snow, left and right the rival, or the arena. On the keys, hold the left Shift to fly at full stick. A radio's raised throttle starts it.

Propellers, camera tilt, stick mode and sound are in the pause menu. A game pad starts in Mode 2. A radio must show its throttle at the bottom once before it may fly.

## The dogfight

First to 3, 5 or 10. The rival comes in three kinds: the Rookie, the Veteran (gets behind you) and the Ace (uses the trees).

- **Missiles follow the path you flew.** A tree does not shake one off; flying through a gap does. When one comes, the nearest gap has an amber ring.
- **Every gap pays:** cool guns, another missile (three at most), some hull back and one part mended. The same gap pays again after 20 seconds.
- **Guns overheat.** Shoot in bursts. The rival's eye swells before it fires.
- **On a radio without a missile button** the missiles go by themselves too.
- **Crash within four seconds of being hit** and it counts as shot down. Any other crash costs no point.

**Six arenas**, on the title, in the pause menu and after a fight: the jungle in the morning, the flooded wood by moonlight (water ends a flight), the gorge in a storm (rock between the ways; the hard route goes over it), the winter wood (firs and pines under deep snow, a little of it still falling, a few old leaf trees left among them, and the shell of an old concrete works), the lost temple in the mist (old stone under roots and moss), and the hall of giants in the last sun. Free flight uses the same one.

In the winter wood the stream is frozen: ice does not end a flight, you can land on it and take off again. It is slippery, the snow beside it swallows a bounce. Everywhere else water still ends a flight.

In the pause menu: the rival, what damage does (parts break, or a plain health bar), how many points win, auto-lock, and whether the guns fire by themselves. Rival, damage and points count from the next fight on.

With auto-lock on, your guns turn a few degrees after the rival and missiles home in on it. With it off, both go straight where the camera looks. The rival always locks on.

## The journey

Up the river in the long-range seven-inch, camp by camp. The first river has 36 stops in three stages of 8.6 kilometres, about ten minutes of clean flying each. "The journey" is on the title and in the pause menu.

- **Masts.** Every 720 metres a lamp hangs on a big tree beside the stream, blinking amber. Stay within 12 metres for two seconds and it lights: the picture is clean again, and that is where you go on from next time.
- **The picture** comes from the masts you lit. Far out and low under the leaves it breaks up, first sparks, then no colour, then snow. Climbing always brings it back. A second without any and you are put back where it was last clean.
- **The pack is real.** Bottom left: how much is left and how many kilometres that is, the way you fly. Top left: how far to the next camp and back to the last one.
- **Camps.** Every twelfth stop is a deck over the stream. Come down on it, or hover just over it, for a fresh pack.
- **A crash** costs the last 100 to 200 metres, and the pack is what it was there. **An empty pack** puts you back at the last camp with a full one. Lit masts stay lit.
- **In the pause menu:** back to the camp, start again (all masts dark), and after the third camp another river (Cruise goes there too).

## Outrun the storm

One way through the jungle, a gap every 30 metres, and a storm behind you. How far do you get? It is on the title and in the pause menu, and flown with the five-inch.

- **The gaps get tighter:** about 2.9 metres across at the start, 2 after a kilometre, 1.4 after three.
- **The storm gets faster.** The bar under your distance is the air between you and it. Every gap you thread holds it back 8 metres; one you leave out lets it jump 10 closer, the next one 20, then 30. Brush the rim on your way through and it neither gains nor loses.
- **You see it come:** the evening turns grey, it rains, and at the end the picture tears.
- **The amber hoop** is the gap that is due, the pale one the gap after it.
- **A crash ends the run.** "Once more", or R while flying, starts again at once.
- **About one gap in five is of stone** from 300 metres on, never two running: a gate, a door in a wall, a small bridge. They are exactly as tight as the storm asks at that distance, where a gap in wood comes out a little wider.
- **Your best run flies with you** as a small blue light. Each of the three storms has a jungle and a best of its own.
- **A best from before the stone gates came** (28 December 2026) is still the distance to beat, but its blue light is gone: it would fly through stone. Your next best brings one back.

## Along the river

Every few hundred metres is another kind of place, never the same twice running, with quiet water between: a flooded wood, a gorge, a hall of giants, a thicket, a clearing, a hall of figs, and a fallen giant you can fly along, under, or through. The light goes through a day on the way from the first camp to the last: morning, mist, a storm, gold, then the moon.

People were here once. What they left, the forest has taken back:

- **Bridges.** From the second mast on, an old stone bridge crosses the stream on about three stretches in five, and you fly under its arch. Now and then it is an aqueduct across the whole valley floor, with more arches to either side that count too.
- **Lost temples.** About every seventh place, the first some three kilometres up: the gaps there are gates and doors in stone walls, and beside the easy way stand a roofless hall, a tower, a colonnade or a terrace. Their doors and windows are yours to thread in any order; they chime and count, and nobody minds one you leave out.
- **Snow country.** From about 14 kilometres the first firs stand among the jungle trees and the far ridges are white. At about 16 the snow lies, and from 16.6 kilometres the stream is frozen: you can land on the ice, and falling onto it costs you no more than falling onto the bank. The wind and the birds change with it. Ten kilometres on it thaws; one journey's length after the first snow it comes again.
- **Abandoned works** in the snow country, where a flooded wood or a fig hall would have been: a concrete shell, a tower, and pipes to fly through.

Stone is as hard as wood, and what you see of it is what you hit. A knock leaves grit and a little dust.

## Cruise

A jungle river that grows ahead of you as you fly and never ends. No clock, no score, no battery to watch. "Cruise the river" is on the title and in the pause menu.

- **You fly a seven-inch:** heavier and calmer than the five-inch, about 60 km/h in Easy, well over 100 flat out in Angle or Manual.
- **Follow the stream** for the easy way, with a gap every 45 to 60 metres. A harder line with tighter gaps runs higher up on one side. Past about 40 metres from the middle the air pushes you back.
- **The display fades** after six seconds. H or a pause brings it back.
- **A crash** puts you back at the last safe spot.
- **It remembers how far you came** and goes on from there. "Start again" in the pause menu goes back to the beginning, and forgets it.
- **"Cruise in the snow"**, beside it on the title and in the pause menu, starts the same river at kilometre 16.6, where the water turns to ice. It leaves how far you really came alone, and "Start again" there goes back to where the snow begins.

The pages after a dogfight and after a storm run offer every other way to play too, under their own rows.

## Above the trees

On the journey and in Cruise you can climb out through the crowns, to 118 metres: forest to the horizon, with ridges on both sides, and clouds or stars. The link to the masts is clean up there, but climbing costs battery, and the lamps are down below.

## The edge

This is about the dogfight and free flight. The area is a circle of 90 metres. From 25 metres off, the display shows the distance and an arrow back; closer in there is a knocking sound, and a grid of light stands where the edge is. Past it you have 12 metres before the video is gone and you are put back. The ceiling works the same way.

## The gaps

There are 39 gaps on three routes. The easy one is a loop: the next gap is always in view from the last.

The winter wood has 51 and the lost temple 56, because there some of the gaps are openings in stone: doors, gates and arches of a bridge on the routes, and a dozen and more that belong to no route and count whenever you thread them, in any order: a window high in a tower, a hole in a roof to dive through, a pipe. Stone is as hard as wood. What you see of it is what you hit.

## Change it

- `DEV.md`: how the parts fit together, and the look to aim for.
- `js/const.js`: the sun, the size of the jungle, the seed. Another seed is another jungle (`index.html?seed=3`); check it with `node tools/test-grow.mjs --seed 3`.
- `js/render/stage.js`, `LOOK`: sunlight, mist, exposure, colour.
- `js/render/lights.js`, `LIGHTS`: the six lights (the sixth is the winter wood's). `js/grow/places.js`, `PLACES`: the places along the river. `js/grow/arenas.js`: the arenas; check one with `node tools/test-grow.mjs --arena gorge`.
- `js/fight/fight.js`, `RULES` and `RIVALS`: guns, missiles, and how good each rival is. Check a change with `node tools/test-fight.mjs`.
- `js/fight/noises.js`, `MIX`: how loud each sound of the fight is.
- `js/journey/journey.js`, `TUNE`: how big the pack is, how long a lamp takes, when the snow begins. `js/journey/link.js`: how far the picture reaches. Check a change with `node tools/test-journey.mjs`.
- `js/fly/craft-spec.js`: the quad's weight, motors and rates.
- `js/grow/plants.js`: how full the forest floor is (`soft`).

## Check it

```bash
node tools/test-grow.mjs
```

```bash
node tools/test-fly.mjs
```

Whole fights between robot pilots, about five minutes:

```bash
node tools/test-fight.mjs
```

Each of the three takes `--arena` with a name from `js/grow/arenas.js`. The winter wood and the lost temple, grown, flown and mapped for the rival, a minute together:

```bash
node tools/test-grow.mjs --arena snow && node tools/test-fly.mjs game --arena snow && node tools/test-fight.mjs nav --arena snow
```

```bash
node tools/test-grow.mjs --arena ruins && node tools/test-fly.mjs game --arena ruins && node tools/test-fight.mjs nav --arena ruins
```

The journey: the link, the pack, and a robot lighting three masts (add `--long` for all three stages; about eight minutes):

```bash
node tools/test-journey.mjs
```

The river as it grows, and a robot flying up it (add `--long` for ten kilometres; about 15 minutes):

```bash
node tools/test-river.mjs
```

```bash
node tools/test-cruise.mjs
```

The same further up: a lost temple at 3 kilometres, and the snow country with its ice, a temple and a works at 16.7 (each about a minute; `--stone` fails where nothing is built):

```bash
node tools/test-river.mjs --first 48 --count 14 --stone
node tools/test-river.mjs --first 278 --count 14 --stone
node --expose-gc tools/test-cruise.mjs --no-trip --from 290
```

When the snow comes and goes, a few seconds:

```bash
node tools/test-climate.mjs
```

To see the snow country without flying there: `index.html?auto=cruise&from=17` starts Cruise at kilometre 17, and does not touch how far you really came.

The land seen from above the trees, two seconds:

```bash
node tools/test-far.mjs
```

The storm: its gaps, and robots of different skill (add `--long` for all three):

```bash
node tools/test-run.mjs
```

`node tools/shoot.mjs` takes pictures and timings in a hidden Chrome on the NVIDIA card; `--window x,y` opens a real window instead, which is the only true test of how smooth it is.

## Where things come from

- Plants, rocks, bark, ground and sky: scans from [Poly Haven](https://polyhaven.com), all CC0 (free for any use). `tools/fetch-scans.py` fetches them, `tools/bake.py` makes `assets/` out of them. The snow (`snow_02`), the temple's stone (`large_sandstone_blocks_01`) and the concrete of the old works (`concrete_layers_02`) are Poly Haven surfaces by Rob Tuytel, CC0 like the rest. The firs and pines of the winter wood are made by `tools/bake_needles.py` from Poly Haven's `fir_sapling` and `pine_sapling_small`, CC0 too, and grown by `js/grow/conifers.js`. The ruins themselves are grown by `js/grow/ruins.js`; none is copied from a real place, a film or a game.
- The shapes of the limbs round the gaps: 48 real boughs with their side branches, grown with [TreeGen](https://github.com/SamG-Coder/ProcThreeTree) (MIT, `vendor/TREEGEN-LICENSE`) and taken over as lines by `tools/bake-limbs.mjs`.
- [three.js](https://threejs.org) r160, MIT, in `vendor/`.
- Flight physics and controller handling: from Sky Sticks (`~/sky-sticks`).
- `tools/card-window.c`: makes a Chrome window work on the NVIDIA card of this laptop. The file says why it is needed.

## License

GPL-3.0. Copyright © 2026 Greg Miller / The Key & Cable Company. Source: <https://github.com/keyandcableco/canopy>. three.js (MIT, `vendor/LICENSE`), the limb shapes from TreeGen (MIT, `vendor/TREEGEN-LICENSE`) and the Poly Haven scans that `assets/` is made from (CC0) keep their own terms.
