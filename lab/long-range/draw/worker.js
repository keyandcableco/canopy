(async () => {
  // a whole jungle grown in a worker while the page flies: does the flight stay smooth, and what does the hand-over cost the page? packed: the worker also does the page's packing (packBark and packGround)
  const S = STAGE, J = JUNGLE, L = LR, gl = S.gl, o = location.origin, meshes = JSON.parse(JSON.stringify(S.meshes)), surfaces = S.assets.json.surfaces;
  const code = `import { growJungle } from '${o}/js/grow/index.js';
    onmessage = e => { const { packed, ...a } = e.data; let t = performance.now(); const J = growJungle(a), grow = performance.now() - t; t = performance.now(); const T = []; let M;
      if (packed) { let nv = 0, ni = 0; for (const b of J.bark) { nv += b.pos.length / 3; ni += b.idx.length; } const buf = new ArrayBuffer(nv * 28), F = new Float32Array(buf), I = new Int8Array(buf), U = new Uint8Array(buf), idx = new Uint32Array(ni), cells = []; let v = 0, i = 0;
        for (const b of J.bark) { const n = b.pos.length / 3, v0 = v, i0 = i; for (let k = 0; k < n; k++, v++) { const o = v * 7, q = v * 28; F[o] = b.pos[k * 3]; F[o + 1] = b.pos[k * 3 + 1]; F[o + 2] = b.pos[k * 3 + 2]; I[q + 12] = b.nor[k * 3] * 127; I[q + 13] = b.nor[k * 3 + 1] * 127; I[q + 14] = b.nor[k * 3 + 2] * 127; F[o + 4] = b.uv[k * 2]; F[o + 5] = b.uv[k * 2 + 1]; U.set(b.col.subarray(k * 4, k * 4 + 4), q + 24); } for (let k = 0; k < b.idx.length; k++) idx[i++] = b.idx[k] + v0; cells.push([...b.lo, ...b.hi, b.surf, i0, b.idx.length]); }
        const cf = Float32Array.from(cells.flat()); M = { buf, idx, cells: cf, items: J.items, sky: J.sky.v, h: J.ground.h, mix: J.ground.mix }; T.push(buf, idx.buffer, cf.buffer); }
      else { M = { bark: J.bark, items: J.items, sky: J.sky.v, h: J.ground.h, mix: J.ground.mix }; for (const b of J.bark) T.push(b.pos.buffer, b.nor.buffer, b.uv.buffer, b.col.buffer, b.idx.buffer); }
      for (const a of Object.values(J.items)) T.push(a.buffer); T.push(J.sky.v.buffer, J.ground.h.buffer, J.ground.mix.buffer); const uniq = [...new Set(T)]; postMessage({ M, grow, pack: performance.now() - t, n: uniq.length, mb: uniq.reduce((a, b) => a + b.byteLength, 0) / 1048576, at: performance.timeOrigin + performance.now() }, uniq); };`;
  const W = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), { type: 'module' }), out = {};
  const got = []; W.onerror = e => got.push({ error: e.message }); W.onmessage = e => { const t = performance.now(), d = e.data; const t1 = performance.now(); got.push({ grow_ms: Math.round(d.grow), pack_ms: +d.pack.toFixed(1), buffers: d.n, MB: +d.mb.toFixed(1), post_to_page_ms: +(performance.timeOrigin + t - d.at).toFixed(1), read_ms: +(t1 - t).toFixed(2) }); keep = d.M; }; let keep;
  // time from handing a frame to the card until the card is done with it: shows hitches that frame gaps can hide
  const lat = []; const R = S.render; S.render = function (...a) { const t = performance.now(); R.apply(this, a); const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); let n = 0; const ch = new MessageChannel(); const look = () => { if (gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED || n++ > 4000) { lat.push(performance.now() - t); gl.deleteSync(f); ch.port1.close(); } else setTimeout(look, 0); }; setTimeout(look, 5); };
  const run = async (name, o) => { lat.length = 0; got.length = 0; const r = await L.fly({ secs: 6, ...o }); out[name] = { gap: r.gap, late: r.late, gpu: r.gpu?.mean, js95: r.cpu.p95, upload: r.upload_js, frame_done_ms: L.stat(lat), got: got.slice() }; };
  await run('no worker', {});
  await run('growing, loose arrays', { each: i => { if (i === 40) W.postMessage({ seed: 11, meshes, density: 1, surfaces }); } });
  await run('growing, packed', { each: i => { if (i === 40) W.postMessage({ packed: true, seed: 12, meshes, density: 1, surfaces }); } });
  // big single uploads against spread ones, by the time the frame is done
  const b = gl.createBuffer(); gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); gl.bufferData(gl.COPY_WRITE_BUFFER, 64 * 1048576, gl.STATIC_DRAW); const src = new Uint8Array(32 * 1048576).map((_, i) => i * 7); let at = 0; const up = n => { n *= 1048576; if (at + n > 64 * 1048576) at = 0; gl.bindBuffer(gl.COPY_WRITE_BUFFER, b); gl.bufferSubData(gl.COPY_WRITE_BUFFER, at, src, 0, n); at += n; };
  for (const m of [1, 2, 4, 8]) await run(`${m} MB each frame`, { secs: 3, each: () => up(m) }); await run('30 MB in one frame, once a second', { secs: 4, each: i => { if (i % 60 === 40) up(30); } });
  S.render = R; delete S.render; W.terminate(); return out;
})()
