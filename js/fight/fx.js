// Canopy — js/fight/fx.js: what a fight looks like. (A stand-in for now: lines for rounds, a ball for a missile, no rival's machine yet.)
import * as THREE from 'three';
export class FightFx {
  constructor(stage, jungle) { this.stage = stage; this.J = jungle; this.g = new THREE.Group(); this.g.visible = false; stage.scene.add(this.g); const m = stage.material ? stage.material({ color: 0x202428, emissive: 0x40e0ff, emissiveIntensity: 3 }) : new THREE.MeshBasicMaterial(); this.box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), m); this.g.add(this.box); }
  begin(fight) { this.g.visible = true; } end() { this.g.visible = false; }
  event(e) {}
  // every picture. fight: null in free flight. flight: yours (for the edge of the area: flight.left metres, flight.high). eye: the camera's place
  update(dt, fight, flight, eye) { if (!fight) return; const P = fight.foe.flight.pose; this.box.position.set(...P.p); this.box.quaternion.set(...P.q); }
}
