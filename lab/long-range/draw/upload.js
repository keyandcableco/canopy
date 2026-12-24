(async () => {
  // how much can go onto the card each frame while the jungle is drawn. The pools are the buffers the drawing itself reads (bark vertices, bark indices, the plants' texture), with free room behind.
  const S = STAGE, L = LR, F = S.forest, g = S.g, gl = S.gl, MB = 1048576, POOL = 48 * MB, out = {}, k = F.bark;
  const grow = (old, size, target) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(target, b); gl.bufferData(target, size + POOL, gl.STATIC_DRAW); gl.bindBuffer(gl.COPY_READ_BUFFER, old); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, 0, size); gl.bindBuffer(gl.COPY_READ_BUFFER, null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); return b; };
  const vs = k.verts * 28, is = k.tris * 12, vb = grow(k.bufs[0], vs, gl.ARRAY_BUFFER), ib = grow(k.bufs[1], is, gl.ELEMENT_ARRAY_BUFFER); gl.deleteVertexArray(k.vao); k.bufs.forEach(b => gl.deleteBuffer(b)); k.bufs = [vb, ib]; k.vao = F.vao(vb, 28, 16, 24, ib);
  const R0 = F.items.h, big = g.texture(1536, R0 + 1024, 'rgba32f', { near: true }), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, F.items.id, 0); gl.bindTexture(gl.TEXTURE_2D, big.id); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, 1536, R0); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); g.drop(F.items); F.items = big;
  const src = new Uint8Array(16 * MB), f32 = new Float32Array(1536 * 4 * 400); for (let i = 0; i < src.length; i++) src[i] = i * 7 + (i >> 9) * 13; for (let i = 0; i < f32.length; i++) f32[i] = i % 977;
  let at = 0; const buf = (b, base, target, n) => i => { if (at + n > POOL) at = 0; gl.bindVertexArray(null); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); gl.bufferSubData(gl.COPY_WRITE_BUFFER, base + at, src, i * 4096 % (8 * MB) & ~3, n); gl.bindBuffer(gl.COPY_WRITE_BUFFER, null); at += n; };
  let row = 0; const tex = n => { const h = Math.max(1, Math.round(n / (1536 * 16))); return () => { if (row + h > 1024) row = 0; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.items.id); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, R0 + row, 1536, h, gl.RGBA, gl.FLOAT, f32, 0); row += h; }; };
  const run = async (name, each, secs = 4) => { const r = await L.fly({ secs, each }); out[name] = { p50: r.gap.p50, p95: r.gap.p95, p99: r.gap.p99, max: r.gap.max, late: r.late + '/' + r.gap.n, gpu: r.gpu?.mean, gpu95: r.gpu?.p95, js: r.cpu.p50, up95: r.upload_js?.p95, upMax: r.upload_js?.max }; at = 0; row = 0; };
  const only = window.CASES || 'all';
  await run('nothing', null);
  for (const m of [.25, .5, 1, 2, 4]) await run(`vertices ${m} MB`, buf(vb, vs, 0, m * MB));
  for (const m of [.25, .5, 1, 2, 4]) await run(`texture ${m} MB`, tex(m * MB));
  await run('indices 1 MB', buf(ib, is, 0, MB)); await run('10 MB once a second', i => { if (i % 60 === 30) buf(vb, vs, 0, 10 * MB)(i); });
  await run('nothing again', null); return out;
})()
