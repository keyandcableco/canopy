// Canopy — js/fly/props.js (from Sky Sticks, unchanged): the same craft with two, three or four blades on each propeller, same size and pitch. Pure maths, runs in Node.
// From measurements, all in ~/sky-sticks/docs/research/quad-specs.md section 3.2: the same propeller sold with two and three blades, on a motor stand; one blade
// shape spun as two, three and four in a wind tunnel; and the E010's own propeller cut from four blades to two.
import { derive } from './physics.js';
// beside three blades at the same rpm. t: thrust, q: the torque it takes. j: how fast the air can come before it stops pulling. Five and six carry the trend on
const M = { 2: { t: 0.732, q: 0.632, j: 1.017 }, 3: { t: 1, q: 1, j: 1 }, 4: { t: 1.183, q: 1.256, j: 0.988 }, 5: { t: 1.31, q: 1.49, j: 0.98 }, 6: { t: 1.42, q: 1.7, j: 0.975 } };
const TINY = 0.53;      // whoop propellers (31 mm) change only about half as much: fitted to the E010's bench test
const HEFT = 0.45, DUCT = 0.5;      // guesses: how much of what a motor has to spin up is blades; how much of a ducted craft's sideways drag is the ducts'
export const PROPS = [{ id: 0, name: 'Its own' }, { id: 2, name: 'Two blades' }, { id: 3, name: 'Three blades' }, { id: 4, name: 'Four blades' }];

// the spec (js/fly/craft-spec.js) with n blades on each propeller. 0, or as many as it has: the spec itself
export function fitted(s, n) {
  const was = s.prop.n; if (!n || n === was) return s; const a = M[was], b = M[n], d = derive(s), e = s.prop.D < 0.045 ? TINY : 1, t = (b.t / a.t) ** e, q = (b.q / a.q) ** e;
  const drag = n / was / Math.sqrt(t);      // sideways drag goes with blades times speed, and fewer blades turn faster for the same lift
  return { ...s, motor: { ...s.motor, j: d.Jm * (1 - HEFT + HEFT * n / was) }, prop: { ...s.prop, n, kT: d.kT * t, c: d.kQ / d.kT * q / t, j0: s.prop.j0 * b.j / a.j, lin: s.prop.lin * (s.duct ? DUCT + (1 - DUCT) * drag : drag) } };
}
