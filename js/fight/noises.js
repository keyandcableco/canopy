// Canopy — js/fight/noises.js: what a fight sounds like. (A stand-in for now.)
export class Noises {
  constructor(sound) { this.s = sound; }
  begin(fight) {} end() {} event(e) {}
  // every picture, also in free flight (fight null) for the edge of the area. still: 1 plays, 0 paused
  frame(dt, fight, flight, eye, yaw, fpv, still) {}
}
