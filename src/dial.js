// Round gauges are drawn in units where the middle is 0 and angles run
// clockwise from the top.
import { clamp, mix } from './game/math.js';

const STANDING = 0.3; // Slower than this, in metres per second, the car stands.
export const gearName = (car) => (car.speed < -STANDING ? 'R' : String(car.gear + 1));
export const shownSpeed = (car) => Math.round(Math.abs(car.speed) < STANDING ? 0 : Math.abs(car.speed) * 3.6); // Kilometres per hour.

export function onDial(degrees, radius) {
  const angle = (degrees * Math.PI) / 180;
  return [Math.sin(angle) * radius, -Math.cos(angle) * radius];
}

export function dialArc(from, to, radius) {
  return `M${onDial(from, radius)} A${radius} ${radius} 0 ${Number(Math.abs(to - from) > 180)} ${Number(to > from)} ${onDial(to, radius)}`;
}

// Where a value from 0 to `max` is on a scale. A needle may go a little past its end.
export const dialAngle = ({ from, to }, value, max) => mix(from, to, clamp(value / max, 0, 1.03));

// The scale has room for the engine at full revs. In thousands.
export const revScale = (redlineRpm) => Math.ceil((redlineRpm * 1.08) / 1000);
