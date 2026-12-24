// Canopy — js/fight/display.js: what a fight adds to the display in the goggles, and the radar and the edge of the area, which free flight has too. (A stand-in for now.)
export class Display {
  constructor(root, stage) { this.root = root; this.stage = stage; }
  resize() {} begin(fight) {} end() {} event(e) {}
  update(dt, fight, flight, fpv) {}
}
