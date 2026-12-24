// Canopy — js/fight/rival-spec.js: the numbers of the rival's machine: a quadcopter too, about 0.84 m across, so it can be seen between the trees and is too wide for the
// tight windows. Pure numbers, no three.js. js/fight/rival.js draws it round these: metres, its own axes (x right, y up, z back, so it looks along -z).
//
//   rotors    at [±0.235, ±0.235] (x, z), the propeller discs 0.02 above its middle, 0.23 across (nine inches), three blades.
//             Order and turning as Betaflight: 0 rear right (clockwise), 1 front right (anticlockwise), 2 rear left (anticlockwise), 3 front left (clockwise).
//   reach     0.70 across the sides, 0.89 from tip to tip corner to corner; r 0.42 is the ball a round has to meet
//   what it bumps into things with: three points on the outer rim of each disc, a foot 0.045 under each motor, and three balls along the middle (0.085, 0.13 fore and aft)
//
// The weight is what such a frame would have with six cells and two small guns (typical figures of nine-inch long-range quads, not a machine anybody weighed), the motors
// a bit stronger than life: nearly six times its weight in thrust. So it leans harder and answers slower than your five-inch, and it cannot stop on the spot.
const D = 0.23, ARM = 0.235, H = 0.02;
export const RIVAL = {
  r: 0.42, propD: D, armH: H, arms: [[ARM, ARM], [ARM, -ARM], [-ARM, ARM], [-ARM, -ARM]],
  // what tools/test-fight.mjs expects of it
  check: { twr: [4.8, 6.2], hover: [0.2, 0.36], top: [15, 17.5], stop16: [0.8, 2.2], turn: [5, 9.5] },
  spec: {
    mass: 2.3, inertia: [0.031, 0.056, 0.028], arms: [[ARM, ARM], [ARM, -ARM], [-ARM, ARM], [-ARM, -ARM]], dirs: [-1, 1, 1, -1], armH: H, duct: 0, leg: 0.065, body: [0.085, 0.01, 0.13],
    cda: [0.036, 0.075, 0.028, 0.085], spinDrag: 2.4e-4,
    motor: { kv: 740, r: 0.042, i0: 1.6, j: 5.2e-5, imax: 75, brushed: false, fric: 0 },
    prop: { n: 3, D, kT: 1.34e-5, c: 0.0175, j0: 0.8, lin: 0.2, lift: 0.012 }, batt: { cells: 6, mah: 8000, r: 0.009, aux: 1.5 },
    // js/fight/ace.js sets speed, tilt, climb and yaw as it goes; these are what it starts with
    fc: {
      easyTilt: 45, easySpeed: 9, easyClimb: 5, easyYaw: 170, tilt: 55, levelRate: 420, idle: 0.055, thrMid: 0.5, thrExpo: 0,
      rates: { roll: { center: 70, max: 420, expo: 0 }, pitch: { center: 70, max: 420, expo: 0 }, yaw: { center: 60, max: 300, expo: 0 } }
    }
  }
};
