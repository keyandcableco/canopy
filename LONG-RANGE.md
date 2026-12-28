# Long-range mode: the plan

Greg, 2026-12-24: "I would love a 'long-range FPV' mode that flies me through a procedurally generated jungle", then: "the journey, with pure cruise as an option, and an increasingly tight gap difficulty as another type of challenge".
Steps 1 to 5 are built: Cruise, the journey, the places and light along the river, and the run before the storm (`DEV.md`, "The river", "The journey", "Places and light" and "The run before the storm"). Greg flew the journey before step 4 ("Absolutely brilliant", 2026-12-24), then said to build on through the night; he has not flown steps 4 and 5 yet. The measurements behind it are in `lab/long-range/studies.md`, the prototypes and pictures beside it.

## What it is

One endless river valley per seed, three ways to fly it.

**Journey** (the main one). You fly upriver, one battery at a time.
- A relay mast on a tall tree every 720 m, close to a minute apart. Stay near it for two seconds and its lamp lights: the picture goes clean and your place is saved.
- A camp every 8.6 km (each twelfth mast), 10 to 15 minutes of flying. A relaxed pilot lands there with about a third of the pack left and gets a fresh one.
- The first river is three such stages, about 27 km, some 40 minutes of clean flying over a few evenings. You start each time from the furthest mast you lit. After the end the river goes on without goals, and a new seed is a new river.
- The nerves are battery and signal. The display shows the kilometres left in the pack beside the kilometres to the next camp and back to the last one, so pushing on or turning back is a real decision.

**Cruise.** The same river. No masts to light, no battery, no signal loss, the display fades away. It never ends.

**Gap run** ("Outrun the storm"). The gaps tighten with distance, from about 2.9 m to 1.3 m (built 2026-12-24; planned 2.6 to 1.0), while a storm front comes up behind and gets faster. One number, your furthest distance, and the ghost of your best run to chase. A run lasts 3 to 6 minutes.

## How it flies

- A heavy 7-inch quad: 1.63 kg, 8.4 Ah Li-ion, 4 times its weight in thrust (today's has 10), about 106 km/h flat out. In open air 21 to 25 km a pack at 60 km/h; less among trees. It leans, stops and turns almost like today's, but climbs a bit over half as fast and hums lower. The gap run uses the five-inch.
- The link is to the last mast you lit. Low and far from it the picture sparkles, loses colour, then snows; climbing over the crowns brings it back (built: a hill in between still costs a little). Real radio numbers would kill it after 300 m, so leaves count for 0.27 of life and hills for 0.15, set by measuring 108 stretches of river: low on the easy way it lasts to a little past the next mast. From first snow to loss is about 30 seconds.
- In a narrow place the snow is held back, so it never hides a gap.

## The world

- A chain of 60 m pieces along a winding valley, grown ahead in the background, the same every time from the same seed, also when you turn round. Eight pieces stand at once.
- You can fly about 50 m to either side of the river; then slopes, thicker mist and a fading link turn you back.
- A director gives every 180 to 420 m a character, never the same twice running, with quiet water between: stream, flooded wood, gorge, hall of giants, thicket, clearing, fallen giant, fig hall. Since 2026-12-28 also a lost temple (one place in seven) and, where the water is ice, an abandoned works. Later: ridge, waterfall, a wreck.
- Winter comes by the kilometre (js/grow/climate.js): firs from 14.4 km, snow from 15.8, ice from 16.6 to 27.1, and again one journey's length (25.9 km) on. The water stays level; the far ridges whiten first.
- Five lights, sliding slowly: morning, mist, storm, gold, moon. (Planned as one per stage; the journey has three stages, so they are spread over the whole way instead: about 5 km each, camp 1 in mist, camp 2 in gold, the last camp at daybreak.)
- A gap every 45 to 60 m instead of every 25, each in sight three seconds before it, with an easy line of at least 2.1 m past every hard one.

## Greg's choices (he said "Yes, start" to the picks, which come first, 2026-12-24)

1. **What a crash costs:** back to the start of that stretch, 10 to 30 seconds. Or: hang a few metres back; or back to the last mast.
2. **How strict battery and signal are:** the picture really breaks up; lose it and you are put back where it was last clean; an empty pack puts you back at the last camp. Or: figures only; or lose either and the quad falls.
3. **The gap run:** a storm chases you. Or: no clock, only tighter gaps.
4. **Above the treetops:** the first version stops at the crowns, the wide view comes as its own step. Or: include it before the first flight.

## Order of work

| Step | What | Done when |
|---|---|---|
| 1 | Heat and loading test: ten minutes of growing, loading and flying at once | 60 fps holds, no hitch over 33 ms, temperature levels off. If not: a half-second of static at each mast hides the loading, and the river gets narrower |
| 2 | The endless river: growing in the background, rolling drawing, sun and shadows that follow, solids, the 7-inch. **Cruise is playable** | a robot flies 10 km with no seam, hitch or crash; Greg flies it with his radio |
| 3 | The journey: masts, link and snow, battery, camps, crash rule, saved place, display | the second evening starts from the first evening's mast |
| 4 | Places and light: the characters above, five lights | twenty pictures, one every 300 m, can be told apart; the dogfight gets the best ones as new arenas |
| 5 | The gap run: storm, tightening, ghost | a robot's distance falls as skill falls; Greg wants a second go |
| 6 | Above the trees: crowns as pictures, far ridges, clouds | climbing out shows no switch, still 60 fps |
| 7 | Later: waterfall, ruins, a wreck, someone else out there. **Partly built 2026-12-28: the ruins** (stone bridges and aqueducts, lost temples, abandoned works) **and a snow country** from about 16 km with a frozen stream, which was not in this plan (Greg asked for the arenas' snow and ruins on the river). Left: the waterfall, a wreck, someone else out there | a robot flies each stage of each river and every storm again (the commands: DEV.md, "The proofs") |

Greg flies after steps 2, 3, 4 and 5; each can change the next.

Steps 4, 5 and 6 were built in the night of 2026-12-24/25 (Greg: "Keep rolling through the night, build as much of this as you can"), before he had flown 4 and 5. How each is made: `DEV.md`. Every climb to 118 m is allowed on the journey too; up there the link is clean but for a hill in between, and only the pack limits it. If that makes the journey too easy, `TOP` in js/grow/river.js is one number.

## What could go wrong

1. **Heat.** From about 76 °C every version falls to 35 to 40 fps, and this mode flies longest while growing the world too. Step 1, done 2026-12-24 (`lab/long-range/heat/`): ten minutes of today's jungle flown at 25 m/s while 300 river pieces were grown and loaded and the sun map was redrawn in tiles. 59.9 fps in every minute, three frames over 25 ms and none over 34 in the ten minutes, graphics card 12 of 16.7 ms, a piece grown in 0.5 s of the 2 s there are, processor 62 to 87 °C. So no fallback is needed so far. That was a hidden browser with a camera instead of the game. The whole game with a robot flying it, 10 km up the river at 20 m/s in a hidden browser, the same day: 60 fps from the second kilometre on, one frame over 25 ms in those nine, 1.9 GB on the card from start to end, processor 67 to 89 °C, card up to 84 °C. The picture was then drawn at 60 to 80% of its size, which turned out to be a fault in the timing, mended the same day (90 to 100% since; `DEV.md`, "Pictures and timing") and stretched. Why it stutters when hot: above about 85 °C the laptop's heat service (thermald) makes every core idle part of the time (`intel_powerclamp`; `/sys/class/thermal/cooling_device8/cur_state` is 0 or more while it does, -1 when off). Twenty seconds of that gave 85 slow frames, none of it gave 1 to 5 a start. A real full-screen window is still to be tested.
2. **Sameness.** All trees share one kind of canopy leaf. Places and light have to carry it; a second leaf scan would help most.
3. **Dullness.** The 7-inch has less than half the punch he is used to, and above 8 m nothing makes you steer. Hence crowns, vines and narrow places across the river.
4. **Snow that nags.** Mast spacing and the 0.4 for leaves are guesses about fun; both are one number.
5. **The dogfight must not break** while flight and drawing are untied from the round 90 m area: `tools/test-fly.mjs` and `tools/test-fight.mjs` after every step.

## For the builder

Where the studies disagreed, this holds:
- Strip pieces of 60 m by 300 m (scenery to 150 m each side, solids and detail to 52 m), not 64 m tiles in all directions. Packed in the worker, about 10.5 MB each, positions relative to the piece; fixed slots in shared buffers, at most 1 MB uploaded a frame.
- Sun map 8192 over a 256 m window that wraps, redrawn in 32 m tiles; sky grid and sunny volume wrap too. Origin shifts by exactly 256 m. The mirror (`fold()`, `HALF`) goes.
- The bounds come out of `js/fly/flight.js` into one object the mode supplies; the round area is one, the river another.
- Every random choice comes from (seed, place), never from one running stream. `growJungle` stays for the dogfight's square, with the same hash as today.
- Masts every 720 m (12 pieces, built 2026-12-24), not 1,400: at 1,400 the link is gone at the midpoint. Camps by the 7-inch's pack (about 9 km), not the five-inch's (4.2 km).
- Plan for the busy-laptop figure: 1.4 s of one core per 100 m grown.
