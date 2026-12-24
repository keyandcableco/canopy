// Canopy — js/fly/craft-spec.js: the numbers of the quad you fly. Plain numbers (no three.js): tools/test-fly.mjs flies it in Node. What it looks like: js/craft.js.
// It starts from Sky Sticks' '5-inch Freestyle' (typical 5-inch on six cells): a shorter, lighter frame and stronger motors, "real physics with a bit more power" (Greg):
// about ten times its own weight in thrust instead of eight. Weight and motors are typical figures, not a machine anybody has weighed.
//
// spec: see js/fly/physics.js (kg, m, s, V, ohm, A). prop.n: blades on each propeller (js/fly/props.js changes it). arms are [x right, z back] in Betaflight motor order:
// rear right, front right, rear left, front left. Turning directions as Betaflight's default ("props in").
// check: what tools/test-fly.mjs expects with its own three blades. cam: where the FPV camera sits, r: how far it reaches from its middle; size: beside the five-inch, for the camera behind it; loud, deep: its
// motors beside the five-inch's
export const CRAFT = {
  r: 0.17, size: 1, loud: 1, deep: 1, cam: { fov: 110, p: [0, 0.03, -0.062] },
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

// The seven-inch for long flights (the river): heavy, calm, four times its own weight in thrust. The frame is an iFlight Chimera7's (327 mm between the motors), the motor and propeller a T-Motor 2807
// KV1250 with 7.5 x 4.6 x 3, whose losses (r, i0) are fitted to the maker's bench table, the pack two times six Li-ion cells: lab/long-range/studies.md, "Craft and link". Inertia and drag are guesses.
// Three numbers the five-inch does without: batt.ocv, the pack's own volts at rest by charge left (a cell; js/fly/physics.js); prop.side, what a propeller gains from air coming in sideways, without which
// hovering would be the cheapest way to fly; fc.easyLead, how hard Easy leans against the drag of its own speed (1/s), or it could not hold a cruise
export const CRUISER = {
  r: 0.27, size: 1.45, loud: 0.72, deep: 0.68, cam: { fov: 110, p: [0, 0.036, -0.098] },
  check: { twr: [3.9, 4.4], amps: [12.5, 14], use: [270, 350], top: [95, 115], easy: [16, 18.5] },
  spec: {
    mass: 1.63, inertia: [7.9e-3, 1.2e-2, 6.4e-3], arms: [[0.116, 0.116], [0.116, -0.116], [-0.116, 0.116], [-0.116, -0.116]], dirs: [-1, 1, 1, -1], armH: 0.015, duct: 0, leg: 0.03, body: [0.045, 0.015, 0.075],
    cda: [0.026, 0.045, 0.020, 0.05], spinDrag: 6e-5,
    motor: { kv: 1250, r: 0.13, i0: 1.6, j: 1.9e-5, imax: 55, brushed: false, fric: 0 },
    prop: { n: 3, D: 0.1905, kT: 7.5e-6, c: 0.0158, j0: 0.70, lin: 0.2, lift: 0.01, side: 0.45 },
    batt: { cells: 6, mah: 8400, r: 0.058, aux: 0.9, ocv: [[0, 2.5], [0.02, 2.85], [0.05, 3.05], [0.1, 3.22], [0.2, 3.4], [0.3, 3.5], [0.4, 3.57], [0.5, 3.64], [0.6, 3.74], [0.7, 3.84], [0.8, 3.94], [0.9, 4.06], [1, 4.18]] },
    fc: {
      easyTilt: 35, easySpeed: 17, easyClimb: 4, easyYaw: 110, easyLead: 0.2, tilt: 45, levelRate: 360, idle: 0.055, thrMid: 0.5, thrExpo: 0,
      rates: { roll: { center: 70, max: 480, expo: 0 }, pitch: { center: 70, max: 480, expo: 0 }, yaw: { center: 60, max: 360, expo: 0 } }
    }
  }
};
