(async () => {
  // a smooth flight along the tour in real time, with something done each frame: L.fly({ v, secs, each }) -> frame gaps, card ms, page ms
  const S = STAGE, J = JUNGLE, L = LR, C = S.camera, P = J.tour, N = P.length, len = [0];
  for (let i = 0; i < N; i++) { const a = P[i], b = P[(i + 1) % N]; len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); } const T = L.tourLen = len[N];
  const at = s => { s = (s % T + T) % T; let a = 0, b = N; while (b - a > 1) { const m = a + b >> 1; len[m] > s ? b = m : a = m; } const f = (s - len[a]) / (len[b] - len[a]), p = P[a], q = P[(a + 1) % N]; return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]; };
  const soft = s => { const o = [0, 0, 0]; for (let k = -3; k <= 3; k++) { const p = at(s + k * .7); for (let i = 0; i < 3; i++) o[i] += p[i] / 7; } return o; };
  L.pose = (s, look = 5) => { const p = soft(s), q = soft(s + look), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; C.position.set(...p); C.rotation.set(Math.atan2(d[1], Math.hypot(d[0], d[2])) * .8, Math.atan2(-d[0], -d[2]), 0); return p; };
  L.fly = ({ v = 14, secs = 4, each = null, from = 0, auto = false, blur = 1, fps = 60 } = {}) => new Promise(done => {
    S.setScale(1); S.auto = auto; S.lens({ blur }); const gap = [], gpu = [], cpu = [], up = [], c = S.clock; let t0 = 0, last = 0, n = 0, s = from; c.poll(); c.last = 0; L.pose(s); S.snap();
    const tick = () => { const now = performance.now(); if (!t0) t0 = now; const dt = last ? (now - last) / 1000 : 1 / fps; if (n > 20) gap.push(now - last); last = now; s += v * Math.min(.05, dt); L.pose(s); const a = performance.now(); if (each) each(n); const b = performance.now(); if (n > 20 && each) up.push(b - a); S.render(Math.min(.05, dt), 12 + (now - t0) / 1000); if (n > 20) { cpu.push(performance.now() - b); if (c.last) { gpu.push(c.last); c.last = 0; } } n++;
      if (now - t0 < secs * 1000) requestAnimationFrame(tick); else { const g = L.stat(gap); done({ gap: g, late: gap.filter(x => x > 25).length, gpu: L.stat(gpu), cpu: L.stat(cpu), upload_js: each ? L.stat(up) : undefined, scale: S.stats.scale }); } }; requestAnimationFrame(tick); });
  return +T.toFixed(1);
})()
