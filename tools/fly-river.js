// Canopy — tools/fly-river.js: the robot flies the real game page up the river, and says for every kilometre how it went. Run through shoot.mjs, which gives it a hidden Chrome:
//   node tools/shoot.mjs index.html --wait 120 --eval "KM=10,SPEED=20,$(cat tools/fly-river.js)"
// WAY='journey' before KM: the robot lights the masts and lands at the camps
// From another kilometre of Cruise: 'index.html?from=15.5' as the page (across the snow line with KM=2; nothing of it is kept as where you have been). cold: 0 jungle to 1 winter where the craft is
// gap: milliseconds from one frame to the next; js: from a frame's time stamp to the end of the game's work in it; heap: MB of the page's memory; slots: MB of river on the card
(async () => {
  const KM_ = window.KM || 10, V = window.SPEED || 20, raf = () => new Promise(r => requestAnimationFrame(t => r(t))), out = [], errs = []; addEventListener('error', e => errs.push(e.message)); addEventListener('unhandledrejection', e => errs.push(String(e.reason && e.reason.stack || e.reason)));
  await GAME.start(window.WAY || 'cruise'); GAME.robot(V); const q = GAME.flight.quad, F = GAME.flight, S = GAME.stage, at = (l, p) => l.length ? +l[Math.min(l.length - 1, l.length * p | 0)].toFixed(1) : 0; let crashes = 0, hits = 0, windows = 0, hung = 0, holes = 0, gpu = 0, low = 1; const on = F.on; F.on = { ...on, crash: (...a) => { crashes++; out.push('crash: ' + a[0] + ' at ' + (-q.p[2]).toFixed(0) + ' m'); on.crash(...a); }, hit: (...a) => { hits++; on.hit(...a); }, window: (...a) => { windows++; on.window(...a); } };
  let was = await raf(), gaps = [], js = [], t0 = was, tk = was, next = Math.floor(-q.p[2] / 1000) + 1; const end = -q.p[2] + KM_ * 1000;
  while (-q.p[2] < end && performance.now() - t0 < KM_ * 1000 / V * 1300 + 30000) {
    const t = await raf(); js.push(performance.now() - t); gaps.push(t - was); was = t; if (F.state !== 'fly') hung++; if (S.river && !S.river.ready(q.p[2])) holes++; gpu = Math.max(gpu, S.stats.gpuMs); low = Math.min(low, S.stats.scale);
    if (-q.p[2] >= next * 1000 || -q.p[2] >= end) {
      const n = gaps.length, over = gaps.filter(g => g > 25).length, bad = gaps.filter(g => g > 34).length; gaps.sort((a, b) => a - b); js.sort((a, b) => a - b); const m = performance.memory;
      out.push(`${(-q.p[2] / 1000).toFixed(2)} km  ${(n / (t - tk) * 1000).toFixed(1)} fps  gap p99 ${at(gaps, .99)} worst ${at(gaps, 1)} (over 25: ${over}, over 34: ${bad})  js p50 ${at(js, .5)} p99 ${at(js, .99)} worst ${at(js, 1)}  gpu now ${S.stats.gpuMs} most ${gpu.toFixed(1)}  scale ${S.stats.scale} least ${low}  heap ${(m.usedJSHeapSize / 1048576).toFixed(0)}  slots ${(S.river.bytes / 1048576).toFixed(0)}  windows ${windows}  touches ${hits}  crashes ${crashes}  frames not flying ${hung}, over a piece not on the card ${holes}  pieces ${[...GAME.R.pieces.keys()].length}  cold ${GAME.R.cold(q.p[2]).toFixed(2)}  gl ${S.gl.getError()}`);
      gaps = []; js = []; gpu = 0; low = 1; tk = t; next++;
    }
  }
  GAME.bot = null; return [...out, `${((performance.now() - t0) / 1000).toFixed(0)} s, errors: ${errs.join(' | ') || 'none'}`];
})()
