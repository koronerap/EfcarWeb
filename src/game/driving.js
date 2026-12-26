// Arcade driving model. The car is described by its speed, the direction it
// travels in and the direction it points to. The gap between the two directions
// is the drift angle, which steering controls directly while sliding.
//
// Angles grow to the left: heading 0 faces +z, a quarter turn left faces +x.
import { approach, clamp, ease, mix, radians, wrapAngle } from './math.js';

const MAX_STEP = 1 / 120;

export function createCarState() {
  return { x: 0, y: 0, z: 0, pitch: 0, roll: 0, speed: 0, travel: 0, heading: 0, steer: 0, looseness: 0, turnRate: 0, acceleration: 0, scoreRate: 0, nitro: 0, boosting: false, impact: 0, gear: 0, shiftLeft: 0, intensity: 0, sinceDrift: Infinity };
}

export const driftAngle = (car) => wrapAngle(car.heading - car.travel);

// input: { throttle, brake, steer, handbrake, nitro }, steer is positive to the left.
export function updateCar(car, input, tuning, dt) {
  const steps = Math.max(1, Math.ceil(dt / MAX_STEP));
  for (let i = 0; i < steps; i++) step(car, input, tuning, dt / steps);
}

function step(car, input, { engine, nitro, grip, drift, steering, slope, score, intensity }, dt) {
  const releasing = Math.abs(input.steer) < Math.abs(car.steer) || input.steer * car.steer < 0;
  car.steer = approach(car.steer, input.steer, (releasing ? steering.releaseRate : steering.pressRate) * dt);

  updateNitro(car, input, nitro, dt);
  updateSpeed(car, input, engine, nitro, slope, dt);

  // The handbrake breaks the tyres loose. They stay loose while the car is sideways.
  const angle = driftAngle(car);
  const fastEnough = car.speed > drift.minSpeed;
  const sliding = car.looseness > 0.2 && Math.abs(angle) > radians(drift.exitAngle);
  // A slide starts at speed only, but it lives on when the car slows down in a bend.
  const loosen = fastEnough ? input.handbrake || sliding : sliding && car.speed > drift.endSpeed;
  car.looseness = approach(car.looseness, loosen ? 1 : 0, (loosen ? drift.looseningRate : drift.recoveryRate) * dt);

  // With grip, steering sets the turning circle and travel follows the nose.
  const speed = Math.abs(car.speed);
  // Slow cars turn a little tighter.
  const pace = Math.min(1, speed / drift.minSpeed);
  const gripTurn = car.steer * Math.min(speed / mix(grip.slowTurnRadius, grip.turnRadius, pace), grip.corneringForce / Math.max(speed, 1)) * Math.sign(car.speed);

  // While loose, the slide itself curves the path and steering changes the angle.
  // Below the speed where slides start, the car turns less the slower it rolls, so it
  // follows a tight bend and never spins on the spot.
  // Nitro pushes where the nose points, which bends the path further into the turn.
  const push = car.boosting ? nitro.acceleration * nitro.driftTurn : 0;
  const slideTurn = (pace * (drift.corneringForce + push) * Math.sin(angle)) / Math.max(speed, drift.minSpeed);
  const maxAngle = radians(drift.maxAngle);
  const deeper = car.steer * angle > 0;
  const room = deeper ? clamp(1 - Math.abs(angle) / maxAngle, 0, 1) : 1;
  const align = mix(drift.alignWithoutThrottle, drift.alignWithThrottle, input.throttle);
  const angleRate = car.steer * radians(drift.steerRate) * room * pace - angle * align;

  // The body needs a moment to follow, so entering and leaving a drift flows.
  const loose = car.looseness * car.looseness * (3 - 2 * car.looseness);
  const wantedTurn = mix(gripTurn, slideTurn + angleRate, loose);
  car.turnRate = ease(car.turnRate, wantedTurn, mix(grip.yawResponse, drift.yawResponse, loose), dt);
  car.heading += car.turnRate * dt;
  car.travel += slideTurn * loose * dt;
  const remaining = driftAngle(car);
  car.travel = car.heading - ease(remaining, 0, grip.alignRate * (1 - loose), dt);

  const loss = drift.speedLoss * Math.abs(Math.sin(angle)) * dt;
  car.speed -= Math.sign(car.speed) * Math.min(loss, Math.abs(car.speed));
  car.x += Math.sin(car.travel) * car.speed * dt;
  car.z += Math.cos(car.travel) * car.speed * dt;

  car.scoreRate = fastEnough ? scoreRate(car, score) : 0;
  updateIntensity(car, intensity, dt);
}

// Drifting fills the tank, holding the button empties it. It also fills slowly
// by itself, but not under a held button, which would keep an empty tank sputtering.
function updateNitro(car, input, nitro, dt) {
  const byItself = input.nitro ? 0 : 1 / nitro.refillSeconds;
  car.nitro = Math.min(1, car.nitro + (car.scoreRate / nitro.driftFillSeconds + byItself) * dt);
  car.boosting = Boolean(input.nitro) && car.nitro > 0 && car.speed >= 0 && !input.brake;
  if (car.boosting) car.nitro = Math.max(0, car.nitro - dt / nitro.burnSeconds);
}

// Each upshift cuts the power for a moment, which makes the car nod.
function updateGear(car, { shiftSpeeds, shiftSeconds }, dt) {
  car.shiftLeft = Math.max(0, car.shiftLeft - dt);
  const gear = shiftSpeeds.filter((speed) => car.speed > speed).length;
  if (gear > car.gear) {
    car.gear = gear;
    if (car.looseness < 0.5) car.shiftLeft = shiftSeconds;
  } else if (car.speed < shiftSpeeds[car.gear - 1] * 0.85) car.gear = gear;
  return car.shiftLeft > 0 ? 0.1 : 1;
}

// Slows a car that rolls against `way` and returns the seconds left after it stood.
function stopFirst(car, way, braking, dt) {
  const against = Math.max(0, -way * car.speed);
  const needed = Math.min(dt, against / braking);
  car.speed += way * braking * needed;
  return dt - needed;
}

function updateSpeed(car, input, engine, nitro, slope, dt) {
  const before = car.speed;
  const power = updateGear(car, engine, dt);
  const maxSpeed = car.boosting ? nitro.maxSpeed : engine.maxSpeed;
  if (car.boosting) {
    // In a slide only a part of the push goes the way the car slides.
    const share = mix(1, nitro.driftPush, car.looseness * clamp(Math.abs(Math.sin(driftAngle(car))) * 2, 0, 1));
    car.speed += nitro.acceleration * share * (1 - car.speed / maxSpeed) * dt;
  }
  // Either pedal first stops a car that rolls the other way. The rest of the step already
  // drives it off, or a slope would push it back a little in every step and hold it there.
  if (input.throttle > 0) {
    const left = stopFirst(car, 1, engine.braking * input.throttle, dt);
    car.speed += engine.acceleration * power * input.throttle * (1 - car.speed / maxSpeed) * left;
  }
  if (input.brake > 0) {
    const left = stopFirst(car, -1, engine.braking * input.brake, dt);
    if (left) car.speed = Math.max(-engine.reverseSpeed, car.speed - engine.acceleration * input.brake * left);
  }
  // Hills slow the car down or push it. This comes after the throttle, so that the car
  // can pull away uphill, and before coasting, which is stronger and keeps it standing.
  car.speed -= slope.pull * Math.sin(car.pitch) * dt;
  if (!input.throttle && !input.brake && !car.boosting) car.speed = approach(car.speed, 0, engine.coasting * dt);
  if (input.handbrake) car.speed = approach(car.speed, 0, engine.handbrakeBraking * dt);
  car.acceleration = dt > 0 ? (car.speed - before) / dt : 0;
}

// 0 to 1: how fast the drift earns points right now. Music follows it.
function scoreRate(car, { minAngle, fullAngle, fullSpeed }) {
  const degrees = (Math.abs(driftAngle(car)) * 180) / Math.PI;
  return clamp((degrees - minAngle) / (fullAngle - minAngle), 0, 1) * clamp(car.speed / fullSpeed, 0, 1);
}

// 0 to 1: builds up while drifting. Camera and atmosphere follow it.
function updateIntensity(car, tuning, dt) {
  if (car.scoreRate > 0) {
    car.sinceDrift = 0;
    car.intensity = Math.min(1, car.intensity + (car.scoreRate / tuning.buildUpSeconds) * dt);
    return;
  }
  // A short pause keeps the mood while the car swings from one side to the other.
  car.sinceDrift += dt;
  if (car.sinceDrift > tuning.holdSeconds) car.intensity = Math.max(0, car.intensity - dt / tuning.recoverSeconds);
}
