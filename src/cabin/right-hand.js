// What the driver's right hand does: it holds the wheel, moves the gear lever
// at every shift and pulls the handbrake. The handbrake matters more, and the hand stays
// on it for as long as the car slides.
import { clamp, ease } from '../game/math.js';

export function createRightHand() {
  let gear;
  let shift = 0; // 1 up, -1 down, for a shift that is still to be made.
  let thrown = 0; // How far the lever is on its way there and back, from 0 to 1.
  let holdLeft = 0;
  let sliding = false;
  return {
    tool: 'wheel', // Or 'lever' or 'handbrake'.
    arrived: 1, // 0 on leaving the last place, 1 with the hand on the tool.
    lever: 0, // -1 to 1, forward for a lower gear.
    pull: 0, // 0 to 1.
    update(car, handbrake, { tools, lever, handbrake: brake }, dt) {
      if (gear !== undefined && car.gear !== gear) {
        shift = Math.sign(car.gear - gear);
        thrown = 0;
      }
      ({ gear } = car);
      holdLeft = handbrake ? brake.holdSeconds : Math.max(0, holdLeft - dt);
      sliding = car.looseness > (sliding ? brake.stayUntil : brake.stayFrom);
      const staying = holdLeft > 0 || sliding;
      if (staying) shift = 0; // Too late for the lever.

      const wanted = staying ? 'handbrake' : shift ? 'lever' : 'wheel';
      if (wanted !== this.tool) {
        this.tool = wanted;
        this.arrived = 0;
      }
      this.arrived = clamp(this.arrived + dt / tools.moveSeconds, 0, 1);
      const there = this.arrived === 1;
      if (this.tool === 'lever' && there) {
        thrown += dt / lever.throwSeconds;
        this.lever = Math.sin(Math.min(1, thrown) * Math.PI) * shift;
        if (thrown >= 1) shift = 0;
      } else this.lever = ease(this.lever, 0, brake.pullRate, dt);
      // A short tap is still a whole pull.
      const pulling = this.tool === 'handbrake' && this.arrived > 0.7 && holdLeft > brake.holdSeconds * 0.4;
      this.pull = ease(this.pull, pulling ? 1 : 0, brake.pullRate, dt);
    },
  };
}
