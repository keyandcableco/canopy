// Canopy — js/fly/craft-spec.js: the numbers of the quad you fly. Plain numbers (no three.js): tools/test-fly.mjs flies it in Node. What it looks like: js/craft.js.
// It starts from Sky Sticks' '5-inch Freestyle' (typical 5-inch on six cells): a shorter, lighter frame and stronger motors, "real physics with a bit more power" (Greg):
// about ten times its own weight in thrust instead of eight. Weight and motors are typical figures, not a machine anybody has weighed.
//
// spec: see js/fly/physics.js (kg, m, s, V, ohm, A). prop.n: blades on each propeller (js/fly/props.js changes it). arms are [x right, z back] in Betaflight motor order:
// rear right, front right, rear left, front left. Turning directions as Betaflight's default ("props in").
// check: what tools/test-fly.mjs expects with its own three blades. cam: where the FPV camera sits, r: how far it reaches from its middle
export const CRAFT = {
  r: 0.17, cam: { fov: 110, p: [0, 0.03, -0.062] },
  check: { twr: [9.5, 10.6], hover: [0.15, 0.24], climb10: [0.45, 0.72], vup: [33, 48], top: [42, 54], fall: [17, 26] },
  spec: {
    mass: 0.62, inertia: [1.42e-3, 2.15e-3, 1.14e-3], arms: [[0.0735, 0.0735], [0.0735, -0.0735], [-0.0735, 0.0735], [-0.0735, -0.0735]], dirs: [-1, 1, 1, -1], armH: 0.012, duct: 0, leg: 0.02, body: [0.04, 0.02, 0.04],
    cda: [0.0126, 0.0205, 0.0108, 0.0235], spinDrag: 1.05e-5,
    motor: { kv: 2020, r: 0.108, i0: 1.3, j: 5.6e-6, imax: 52, brushed: false, fric: 0 },
    prop: { n: 3, D: 0.127, kT: 1.3e-6, c: 0.01, j0: 0.84, lin: 0.25, lift: 0.008 }, batt: { cells: 6, mah: 1300, r: 0.03, aux: 0.6 },
    // the flight controller: Easy for flying between trees (7 m/s), Angle to 50 degrees, and the rates of a plain Betaflight quad for Manual
    fc: {
      easyTilt: 35, easySpeed: 7, easyClimb: 3, easyYaw: 150, tilt: 50, levelRate: 480, idle: 0.055, thrMid: 0.5, thrExpo: 0,
      rates: { roll: { center: 70, max: 670, expo: 0 }, pitch: { center: 70, max: 670, expo: 0 }, yaw: { center: 70, max: 560, expo: 0 } }
    }
  }
};
