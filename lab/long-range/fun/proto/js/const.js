// Canopy — js/const.js: what every part agrees on.
// towards the sun: mid-morning, about 52 degrees up, from ahead and to the right of the start, so most of the first flight is into the light
export const SUN = (v => { const l = Math.hypot(...v); return v.map(x => x / l); })([0.42, 1.0, -0.66]);
export const HALF = 120;      // the grown square runs from -HALF to HALF in x and z
export const PLAY = 90;       // you may fly this far from the middle; beyond it is scenery in the mist
export const SEED = 7;
