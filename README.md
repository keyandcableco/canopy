# Canopy

Fly a five-inch FPV quad through a jungle, through the gaps that limbs, roots and vines leave, and fight a rival quad among the trees. It runs in Chrome on this laptop; nothing is uploaded anywhere.

One patch of jungle so far, with two ways to play it: a dogfight against one rival, or free flight. More levels, UFOs and a long-range mode are planned (Claude's notes for this folder).

## Play

Open **Canopy** from the applications menu, or:

```bash
/usr/bin/python3 ~/canopy/serve.py --open
```

It opens full screen on the NVIDIA card, on whichever screen has the higher refresh rate. Loading takes about ten seconds. Closing the window (Alt+F4) stops everything.
`--intel` uses the Intel graphics instead: plainer and slower.

| | Keys | Game pad | Radio |
|---|---|---|---|
| Fly | WASD is the left stick, arrows the right | sticks | sticks |
| Pause and settings | Esc | Start | Esc on the keyboard |
| Camera: on the quad, or behind it | V | left face button | V |
| Flight mode: Easy, Angle, Manual | M | Select | M |
| Start again (free flight; in a fight it is in the menu) | R | top face button | C1 on the DJI controller, or R |
| Hide the display | H | | H |
| Fire the guns | Space | right trigger | by themselves |
| Send a missile | E | left trigger | C1 on the DJI controller, or by itself |
| Auto-lock on and off | L | L on the keyboard | L on the keyboard |

On the title, up and down choose between dogfight and free flight, left and right the rival. A radio's raised throttle starts it.

Propellers, camera tilt, stick mode and sound are in the pause menu. A radio must show its throttle at the bottom once before it may fly.

## The dogfight

First to 3, 5 or 10. The rival comes in three kinds: the Rookie, the Veteran (gets behind you) and the Ace (uses the trees).

- **Missiles follow the path you flew.** A tree does not shake one off; flying through a gap does. When one comes, the nearest gap has an amber ring.
- **Every gap pays:** cool guns, another missile (three at most), some hull back and one part mended. The same gap pays again after 20 seconds.
- **Guns overheat.** Shoot in bursts. The rival's eye swells before it fires.
- **On a radio without a missile button** the missiles go by themselves too.
- **Crash within four seconds of being hit** and it counts as shot down. Any other crash costs no point.

In the pause menu: the rival, what damage does (parts break, or a plain health bar), how many points win, auto-lock, and whether the guns fire by themselves. Rival, damage and points count from the next fight on.

With auto-lock on, your guns turn a few degrees after the rival and missiles home in on it. With it off, both go straight where the camera looks. The rival always locks on.

## The edge

The area is a circle of 90 metres. From 25 metres off, the display shows the distance and an arrow back; closer in there is a knocking sound, and a grid of light stands where the edge is. Past it you have 12 metres before the video is gone and you are put back. The ceiling works the same way.

## The gaps

There are 39 gaps on three routes. The easy one is a loop: the next gap is always in view from the last.

## Change it

- `DEV.md`: how the parts fit together, and the look to aim for.
- `js/const.js`: the sun, the size of the jungle, the seed. Another seed is another jungle (`index.html?seed=3`); check it with `node tools/test-grow.mjs --seed 3`.
- `js/render/stage.js`, `LOOK`: sunlight, mist, exposure, colour.
- `js/fight/fight.js`, `RULES` and `RIVALS`: guns, missiles, and how good each rival is. Check a change with `node tools/test-fight.mjs`.
- `js/fight/noises.js`, `MIX`: how loud each sound of the fight is.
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

`node tools/shoot.mjs` takes pictures and timings in a hidden Chrome on the NVIDIA card; `--window x,y` opens a real window instead, which is the only true test of how smooth it is.

## Where things come from

- Plants, rocks, bark, ground and sky: scans from [Poly Haven](https://polyhaven.com), all CC0 (free for any use). `tools/fetch-scans.py` fetches them, `tools/bake.py` makes `assets/` out of them.
- [three.js](https://threejs.org) r160, MIT, in `vendor/`.
- Flight physics and controller handling: from Sky Sticks (`~/sky-sticks`).
- `tools/card-window.c`: makes a Chrome window work on the NVIDIA card of this laptop. The file says why it is needed.
