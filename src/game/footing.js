// The ground under everything that moves. The open lot and the levels are flat, the
// town brings its terrain.
import { ease } from './math.js';

const FLAT = { height: () => 0, normal: () => [0, 1, 0] };

export let ground = FLAT;
export const standOn = (terrain) => (ground = terrain ?? FLAT);

const FOLLOWS = 16; // How fast the car takes on a new slope, per second.

// Puts the car on its wheels: `y` is the height under it, `pitch` lifts its nose and
// `roll` its left side. Without a time it stands there at once.
export function settle(car, { frontAxle, rearAxle, frontWheelX }, dt = Infinity) {
  const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
  const under = (aside, ahead) => ground.height(car.x + aside * cos + ahead * sin, car.z - aside * sin + ahead * cos);
  const [frontLeft, frontRight] = [under(frontWheelX, frontAxle), under(-frontWheelX, frontAxle)];
  const [rearLeft, rearRight] = [under(frontWheelX, rearAxle), under(-frontWheelX, rearAxle)];
  const [front, rear] = [(frontLeft + frontRight) / 2, (rearLeft + rearRight) / 2];
  const length = frontAxle - rearAxle;
  car.y = rear + ((front - rear) * -rearAxle) / length;
  car.pitch = ease(car.pitch, Math.atan((front - rear) / length), FOLLOWS, dt);
  car.roll = ease(car.roll, Math.atan((frontLeft + rearLeft - frontRight - rearRight) / (4 * frontWheelX)), FOLLOWS, dt);
}

// Turns an object the way the car stands. Its rotation order must be YXZ.
export function stand(object, car) {
  object.position.set(car.x, car.y, car.z);
  object.rotation.set(-car.pitch, car.heading, car.roll, 'YXZ');
}
