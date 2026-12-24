# Canopy

Fly a five-inch FPV quad through a jungle, through the gaps that limbs, roots and vines leave. It runs in Chrome on this laptop; nothing is uploaded anywhere.

This is the look test: one patch of jungle, no enemies. The dogfight comes next (the plan is in Claude's notes for this folder).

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
| Start again | R | top face button | R |
| Hide the display | H | | H |

Propellers, camera tilt, stick mode and sound are in the pause menu. A radio must show its throttle at the bottom once before it may fly.

There are 39 gaps on three routes. The easy one is a loop: the next gap is always in view from the last.

## Change it

- `DEV.md`: how the parts fit together, and the look to aim for.
- `js/const.js`: the sun, the size of the jungle, the seed. Another seed is another jungle (`index.html?seed=3`); check it with `node tools/test-grow.mjs --seed 3`.
- `js/render/stage.js`, `LOOK`: sunlight, mist, exposure, colour.
- `js/fly/craft-spec.js`: the quad's weight, motors and rates.
- `js/grow/plants.js`: how full the forest floor is (`soft`).

## Check it

```bash
node tools/test-grow.mjs
```

```bash
node tools/test-fly.mjs
```

`node tools/shoot.mjs` takes pictures and timings in a hidden Chrome on the NVIDIA card; `--window x,y` opens a real window instead, which is the only true test of how smooth it is.

## Where things come from

- Plants, rocks, bark, ground and sky: scans from [Poly Haven](https://polyhaven.com), all CC0 (free for any use). `tools/fetch-scans.py` fetches them, `tools/bake.py` makes `assets/` out of them.
- [three.js](https://threejs.org) r160, MIT, in `vendor/`.
- Flight physics and controller handling: from Sky Sticks (`~/sky-sticks`).
- `tools/card-window.c`: makes a Chrome window work on the NVIDIA card of this laptop. The file says why it is needed.
