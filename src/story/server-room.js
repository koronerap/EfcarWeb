// The old living room of Efe with its servers: lamps that flicker, a fan that turns and
// how loud all of it hums. How fast is in story.json.
import { data } from '../data/index.js';
import { ease } from '../game/math.js';

const LAMPS = 3; // Groups of lamps in the model.

export function createServerRoom(group) {
  const lamps = Array.from({ length: LAMPS }, (_, i) => group.getObjectByName(`serverLights${i + 1}`));
  const blades = group.getObjectByName('fanBlades');
  let time = 0;
  let level = 0; // How hard they work, from 0 to 1.
  return {
    // `work` is what a shot asks for. With `jump` it is reached at once.
    update(work, jump, dt) {
      const { blinkSeconds, calmSeconds, fanTurns, settleRate } = data.story.servers;
      level = jump ? work : ease(level, work, settleRate, dt);
      time += dt;
      lamps.forEach((lamp, i) => {
        // The first group stays on when nothing is left to do.
        const seconds = level > 0.5 ? blinkSeconds[i] : calmSeconds * (i + 1);
        lamp.visible = level > 0.5 ? time % (seconds * 2) < seconds * 1.4 : i === 0 || time % (seconds * 2) < seconds * 0.4;
      });
      blades.rotation.z += fanTurns * level * Math.PI * 2 * dt;
    },
    get level() {
      return level;
    },
  };
}
