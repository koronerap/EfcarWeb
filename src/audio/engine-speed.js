import { clamp, mix } from '../game/math.js';

// Engine revolutions from road speed and gear. They climb through each gear and
// drop at every shift.
export function engineRpm(car, throttle, { shiftSpeeds, maxSpeed }, { idleRpm, redlineRpm, wheelspinRpm }) {
  const top = shiftSpeeds[car.gear] ?? maxSpeed;
  const reach = Math.abs(car.speed) / top;
  const floor = car.gear === 0 ? idleRpm : 0;
  const rolling = mix(floor, redlineRpm, clamp(reach, 0, 1.08));
  const spinning = car.looseness * throttle * wheelspinRpm;
  return clamp(rolling + spinning, idleRpm, redlineRpm * 1.08);
}
