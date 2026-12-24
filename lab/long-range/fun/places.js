(async () => {
  // PLACE({ ... }): the same generator and the same scans on other land or with other planting; grown again each time. Returns what it cost to grow.
  const L0 = { ...STAGE.look }, { growJungle } = await import('/js/grow/index.js');
  window.PLACE = async (o, look = {}) => { globalThis.PROTO = o; Object.assign(STAGE.look, L0, look); const t = performance.now(); window.JUNGLE = growJungle({ seed: 7, meshes: STAGE.meshes, density: 1, surfaces: STAGE.assets.json.surfaces }); await STAGE.setWorld(JUNGLE); return Math.round(performance.now() - t) + ' ms, ' + JUNGLE.windows.length + ' gaps, lost ' + JUNGLE.stats.lost.length; };
  // over the stream's middle at z, h metres above the water or the ground, looking along -z (dz metres on)
  const X = z => { let b = 1e9, x = 0; for (let a = -40; a < 40; a += .25) { const y = JUNGLE.height(a, z); if (y < b) { b = y; x = a; } } return x; };
  window.ALONG = async (z, h, pitch = 0, dz = 14) => { const x = X(z), x1 = X(z - dz), y = Math.max(JUNGLE.height(x, z), JUNGLE.waterY) + h; await CAM(x, y, z, Math.atan2(x - x1, dz) * 57.3, pitch); return [x, y, z]; };
  return true;
})()