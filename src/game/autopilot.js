// Drives a road in one long drift. Used behind the main menu and by the tests.
import { driftAngle } from './driving.js';
import { clamp, wrapAngle } from './math.js';
import { pointAt } from './track.js';

// `pace` is the share of the available cornering used, `swing` how early the
// driver corrects the turning body.
export function autopilot(car, track, place, driving, { pace, swing }) {
  const ahead = pointAt(track, place.along + car.speed * 0.45);
  const wander = wrapAngle(car.travel - place.heading);
  const turn = ahead.curvature * car.speed - wander * 1.1 - place.lateral * 0.05;
  const wanted = Math.asin(clamp((turn * car.speed) / driving.drift.corneringForce, -0.82, 0.82));
  const loose = car.looseness > 0.5;
  // Starts correcting before the car reaches the angle, since the body swings on.
  const swinging = car.turnRate - (driving.drift.corneringForce * Math.sin(driftAngle(car))) / Math.max(car.speed, driving.drift.minSpeed);
  const steer = loose ? (wanted - driftAngle(car)) * 4 - swinging * swing : (turn * car.speed) / driving.grip.corneringForce;
  // Lifts off, like a careful player, when the bend is too tight for the speed.
  const bend = Math.max(...[0.3, 0.8, 1.3].map((time) => Math.abs(pointAt(track, place.along + car.speed * time).curvature)));
  const fastest = Math.sqrt((driving.drift.corneringForce * pace) / Math.max(bend, 0.001));
  const throttle = car.speed > fastest ? 0 : 1;
  return { throttle, brake: 0, steer: clamp(steer, -1, 1), handbrake: !loose && Math.abs(wanted) > 0.2 && car.speed > 15, nitro: false };
}

const STOPPED = 0.5; // Metres per second.

// Stays on the road and comes to a stop within `metres`, the distance still to roll.
// `slowest` is the least the brake is pressed.
export function rollOut(car, track, place, driving, { driver, metres, slowest }) {
  if (car.speed < STOPPED) return { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  const needed = car.speed ** 2 / (2 * Math.max(metres, 1)) / driving.engine.braking;
  const { throttle, steer } = autopilot(car, track, place, driving, driver);
  // The autopilot lifts off before a bend that is too tight for the speed.
  return { throttle: 0, brake: throttle ? clamp(needed, slowest, 1) : 1, steer, handbrake: false, nitro: false };
}
