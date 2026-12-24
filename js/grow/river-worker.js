// Canopy — js/grow/river-worker.js: grows the river beside the page, one piece at a time. In: { start: { seed, meshes, surfaces } } once, then { k, from, to }: grow piece k, and afterwards remember only what belongs to pieces from..to.
// Out: { piece } with its big arrays handed over, or { k, error }.
import { Grower } from './piece.js';

let G = null;
onmessage = ({ data: d }) => {
  if (d.start) { G = new Grower(d.start); return; }
  try { const { piece, hand } = G.grow(d.k); postMessage({ piece }, hand); G.forget(d.from, d.to); } catch (e) { postMessage({ k: d.k, error: String(e?.stack || e) }); }
};
