import { Grower, bytes } from './js/grow/piece.js';
let G = null; onmessage = e => { const m = e.data; if (m.init) { G = new Grower(m.init); postMessage({ ready: true }); return; } const t = performance.now(); G.t = {}; const p = G.finish(m.k); G.forget(m.k - 1, m.k + 9); const ms = performance.now() - t, b = bytes(p); delete p.stats.by;
  const give = [p.ground.h.buffer, p.ground.mix.buffer, p.bark.buf, p.bark.idx.buffer, p.sky.v.buffer, ...Object.values(p.items).map(a => a.buffer), p.solids.kind.buffer, p.solids.at.buffer, p.solids.data.buffer, p.solids.start.buffer, p.solids.refs.buffer];
  // the ground is still wanted for the next piece: send a copy of it
  p.ground.h = p.ground.h.slice(); p.ground.mix = p.ground.mix.slice(); give[0] = p.ground.h.buffer; give[1] = p.ground.mix.buffer; const t1 = performance.now(); postMessage({ k: m.k, ms, p, b, t: G.t, sent: performance.timeOrigin + performance.now() }, give); void t1; };
