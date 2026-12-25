// How the body of the car moves on its springs. Its weight wants to go straight on while
// the tyres push the car another way, so it leans out of a bend or a drift, dips its nose
// under braking and sits down at the back under power.
import { clamp, radians } from './math.js';
import { createSpring } from './spring.js';

const HARDEST = 1.2; // Shares of the full lean that a crash or a jump of the car can ask for.
const LEAST_TRAVEL = 0.012; // Metres the springs of the lowest car still move.

export function createBodyMotion() {
  const roll = createSpring();
  const pitch = createSpring();
  const lift = createSpring();
  let last; // The motion of the car a moment ago.
  let time = 0;

  // `pose` is how the body sits: `roll` lifts its left side, `pitch` lowers its nose.
  const pose = { roll: 0, pitch: 0, lift: 0 };
  return {
    pose,
    // `slide` says how much the tyres hop, `height` how far the car is raised or lowered.
    update(car, { bodyRoll, bodyPitch, suspension }, { driving, body }, { slide, height }, dt) {
      const motion = [car.speed * Math.sin(car.travel), car.speed * Math.cos(car.travel)];
      if (!(dt > 0) || !last) {
        last = motion;
        return pose;
      }
      // The push of the tyres, seen from the car.
      const [x, z] = motion.map((value, i) => (value - last[i]) / dt);
      last = motion;
      const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
      const left = clamp((x * cos - z * sin) / driving.grip.corneringForce, -HARDEST, HARDEST);
      const ahead = clamp((x * sin + z * cos) / driving.engine.braking, -HARDEST, HARDEST);
      if (car.impact > 1) {
        const kick = clamp(car.impact / 10, 0, 1) * suspension.impactKick;
        roll.velocity += kick * left;
        pitch.velocity -= kick * ahead * 0.5;
      }
      const { frequency, damping } = suspension;
      roll.step(left * radians(bodyRoll), frequency, damping, dt);
      pitch.step(-ahead * radians(bodyPitch), frequency, damping, dt);

      // Uneven asphalt and hopping tyres keep the body alive.
      time = (time + dt) % 1000;
      const speed = clamp(Math.abs(car.speed) / driving.engine.maxSpeed, 0, 1);
      const bumps = speed * suspension.roadBumps + slide * speed * suspension.slideShake;
      const shudder = Math.sin(time * 61) * 0.6 + Math.sin(time * 97 + 1) * 0.4;
      lift.step(Math.sin(time * 23) * bumps * 0.5, frequency * 2, damping, dt);

      // The lower a corner comes, the harder its spring, and it never sinks further than
      // the wheel has room in its arch.
      const travel = Math.max(LEAST_TRAVEL, suspension.travel + height);
      const lowest = Math.abs(roll.value) * body.frontWheelX + Math.abs(pitch.value) * body.frontAxle;
      const held = (1 + (lowest / travel) ** 4) ** -0.25;
      pose.roll = roll.value * held + Math.sin(time * 71) * bumps * 0.35;
      pose.pitch = pitch.value * held + shudder * bumps * 0.25;
      pose.lift = lift.value + shudder * bumps * 0.3;
      return pose;
    },
  };
}
