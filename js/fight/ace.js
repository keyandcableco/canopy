// Canopy — js/fight/ace.js: the one who flies against you. (A stand-in for now: it goes round the easy way and shoots when it can.)
import { Racer, loopLine, nearestOn } from '../fly/course.js';
export class Ace {
  constructor(fight, me, level) { this.F = fight; this.me = me; this.level = level; this.line = loopLine(fight.J.tour); this.r = new Racer(me.quad, me.flight.pilot, this.line, { speed: 5, skill: 1 }); this.rest = { roll: 0, pitch: 0, yaw: 0, thr: 0.5 }; }
  reset() { this.r.i = nearestOn(this.line, this.me.p); }
  step(dt) { if (!this.me.flying) return this.rest; const s = this.r.step(dt); s.guns = this.me.track; s.missile = this.me.locked; return s; }
}
