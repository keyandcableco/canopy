// The game's jungle in Node, once, for the study's scripts (imports the game's own code, changes nothing there).
import fs from 'node:fs';
export const ROOT = '/home/gregory/canopy/';
export const { Solids, qrot, qirot } = await import(ROOT + 'js/fly/collide.js');
export const { growJungle } = await import(ROOT + 'js/grow/index.js');
export const { PLAY, SEED, HALF } = await import(ROOT + 'js/const.js');
export function jungle() {
  const file = ROOT + 'assets/assets.json', meshes = JSON.parse(fs.readFileSync(file, 'utf8')).meshes; const t = performance.now(), J = growJungle({ seed: SEED, meshes });
  console.log(`jungle: ${((performance.now() - t) / 1000).toFixed(2)} s, ${J.solids.n} solids, ${J.solids.grid.size} cells of 2 m, ${J.windows.length} windows`); return J;
}
export const temp = () => (+fs.readFileSync('/sys/class/thermal/thermal_zone1/temp', 'utf8') / 1000).toFixed(0) + ' C';
