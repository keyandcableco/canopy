(async () => {
  // helpers put on the page of view.html (injected by shoot.mjs --do). Nothing here is part of the game.
  const S = window.STAGE, J = window.JUNGLE, gl = S.gl, g = S.g, C = S.camera, rad = Math.PI / 180;
  const raf = () => new Promise(r => requestAnimationFrame(r)), one = new Uint8Array(4);
  const L = window.LR = {};
  L.finish = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
  L.stat = a => { const s = [...a].sort((x, y) => x - y), q = k => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(2); return s.length ? { n: s.length, mean: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(2), p50: q(.5), p95: q(.95), p99: q(.99), max: q(1) } : null; };
  // bytes of a texture made by g.texture()
  const BPP = { rgba8: 4, srgb8a8: 4, rgb10a2: 4, r8: 1, rg8: 2, rgba16f: 8, r11g11b10f: 4, r16f: 2, r32f: 4, rgba32f: 16, r32ui: 4, d16: 2, d24: 4 };
  L.bytes = (t, layers = 1, depth = 1) => { let n = 0, w = t.w, h = t.h, d = depth; for (let i = 0; i < t.levels; i++) { n += w * h * d * layers * BPP[t.kind]; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); d = Math.max(1, d >> 1); } return n; };
  // the card's own time for one still view, averaged over n frames with the camera creeping (dt set, so blur runs)
  L.gpu = async (x, y, z, yaw, pitch, n = 40, v = 0) => { await CAM(x, y, z, yaw, pitch); S.setScale(1); S.auto = false; const c = S.clock, a = [], cpu = []; const f = [-Math.sin(yaw * rad), 0, -Math.cos(yaw * rad)]; c.last = 0; for (let i = 0; i < n; i++) { if (v) { C.position.x += f[0] * v / 60; C.position.z += f[2] * v / 60; } const t = performance.now(); S.render(1 / 60, 12 + i / 60); cpu.push(performance.now() - t); await raf(); c.poll(); if (c.last && i > 8) a.push(c.last); } const s = L.stat(a); return { gpu: s && s.mean, p95: s && s.p95, cpu: L.stat(cpu).p50, tris: S.stats.tris, calls: S.stats.calls, plants: S.forest.nPlants }; };
  // the same by pass
  L.passes = async (x, y, z, yaw, pitch, n = 40) => { await CAM(x, y, z, yaw, pitch); S.setScale(1); return S.profile(n); };
  // every n-th read back picture, for comparing: bytes of the canvas
  L.grab = () => { const w = S.w, h = S.h, b = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  L.raf = raf; return true;
})()
