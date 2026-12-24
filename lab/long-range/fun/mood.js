(async () => {
  // the same trees in other light: only the numbers in STAGE.look change, and for dusk the sun's direction (regrown, as the light holes follow the sun)
  const L0 = { ...STAGE.look };
  window.MOOD = {
    morning: {},
    storm: { sun: [.5, .55, .6], sunMist: .5, sky: [1.5, 1.75, 1.95], fog: .017, fogH: 30, fogAll: .0055, mistSky: .30, contrast: 1.6, colour: .95, wind: 3.2 },
    whiteout: { sun: [5, 4.8, 4.3], sunMist: 1.2, sky: [3.4, 3.6, 3.7], fog: .045, fogH: 9, fogAll: .004 },
    moon: { sun: [.55, .85, 1.35], sunMist: 2.6, sky: [.035, .06, .11], leak: .22, evHi: 2.6, key: .16, contrast: 1.5, colour: .9 },
    gold: { sun: [26, 11.5, 4.6], sunMist: 2.4, sky: [1.9, 1.75, 2.1], leak: .25, colour: 1.3 }
  };
  window.SETMOOD = k => { Object.assign(STAGE.look, L0, MOOD[k]); return k; };
  window.LOWSUN = async (elev, azOff = 0) => { const c = await import('/js/const.js'), a = Math.atan2(-.66, .42) + azOff, e = elev * Math.PI / 180, S = c.SUN; S[0] = Math.cos(e) * Math.cos(a); S[1] = Math.sin(e); S[2] = Math.cos(e) * Math.sin(a); STAGE.sun.kx = S[0] / S[1]; STAGE.sun.kz = S[2] / S[1]; const g = await import('/js/grow/index.js'); window.JUNGLE = g.growJungle({ seed: 7, meshes: STAGE.meshes, density: 1, surfaces: STAGE.assets.json.surfaces }); await STAGE.setWorld(JUNGLE); return true; };
  return true;
})()