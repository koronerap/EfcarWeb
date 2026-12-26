import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCarState, driftAngle, updateCar } from '../src/game/driving.js';

const tuning = JSON.parse(await readFile(new URL('../src/data/driving.json', import.meta.url), 'utf8'));
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const degrees = (car) => (driftAngle(car) * 180) / Math.PI;

function drive(car, seconds, input, dt = 1 / 60) {
  let widest = 0;
  for (let time = 0; time < seconds - dt / 2; time += dt) {
    updateCar(car, { ...idle, ...input }, tuning, dt);
    widest = Math.max(widest, Math.abs(degrees(car)));
  }
  return widest;
}

function startDrift(dt) {
  const car = createCarState();
  drive(car, 3, { throttle: 1 }, dt);
  drive(car, 0.5, { throttle: 1, steer: 1, handbrake: true }, dt);
  return car;
}

test('steering alone keeps grip and leaves the music alone', () => {
  const car = createCarState();
  drive(car, 3, { throttle: 1 });
  assert.ok(drive(car, 3, { throttle: 1, steer: 1 }) < tuning.score.minAngle);
  assert.equal(car.intensity, 0);
});

test('a handbrake tap starts a drift that throttle can hold', () => {
  const car = startDrift();
  assert.ok(degrees(car) > 20, `angle ${degrees(car)}`);
  drive(car, tuning.intensity.buildUpSeconds + 1, { throttle: 1, steer: 0.4 });
  assert.ok(degrees(car) > 20, `held angle ${degrees(car)}`);
  assert.ok(car.speed > tuning.drift.minSpeed + 4, `speed ${car.speed}`);
  assert.equal(car.intensity, 1);
});

test('the car never spins past the maximum angle', () => {
  const car = startDrift();
  assert.ok(drive(car, 6, { throttle: 1, steer: 1 }) <= tuning.drift.maxAngle);
});

test('countersteer swings the drift to the other side without losing the mood', () => {
  const car = startDrift();
  drive(car, tuning.intensity.buildUpSeconds + 1, { throttle: 1, steer: 0.4 });
  drive(car, 1.2, { throttle: 1, steer: -1 });
  assert.ok(degrees(car) < -20, `angle ${degrees(car)}`);
  assert.ok(car.intensity > 0.9);
});

test('letting go straightens the car and the music recovers', () => {
  const car = startDrift();
  drive(car, tuning.intensity.recoverSeconds + 3, {});
  assert.ok(Math.abs(degrees(car)) < 2, `angle ${degrees(car)}`);
  assert.equal(car.intensity, 0);
});

test('braking to a stop then reversing moves backwards', () => {
  const car = createCarState();
  drive(car, 1, { throttle: 1 });
  drive(car, 4, { brake: 1 });
  assert.equal(car.speed, -tuning.engine.reverseSpeed);
});

test('30 and 144 frames per second drive alike', () => {
  const [slow, fast] = [1 / 30, 1 / 144].map((dt) => {
    const car = startDrift(dt);
    drive(car, 3, { throttle: 1, steer: 0.4 }, dt);
    return car;
  });
  assert.ok(Math.hypot(slow.x - fast.x, slow.z - fast.z) < 4, `gap ${Math.hypot(slow.x - fast.x, slow.z - fast.z)}`);
});

test('a frame without any time changes nothing', () => {
  const car = createCarState();
  updateCar(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, tuning, 0);
  for (const [name, value] of Object.entries(car)) if (typeof value === 'number') assert.ok(!Number.isNaN(value), name);
});

test('a car that rolls the wrong way on a hill stops and drives off', () => {
  for (const slope of [0.22, 0.05, 0, -0.05, -0.22]) {
    for (const pedal of [{ throttle: 0.6 }, { throttle: 1 }, { brake: 1 }]) {
      const way = pedal.brake ? -1 : 1;
      const car = Object.assign(createCarState(), { pitch: Math.atan(slope), speed: -5 * way });
      drive(car, 3, pedal);
      assert.ok(car.speed * way > 3, `${JSON.stringify(pedal)} on ${slope}: ${car.speed.toFixed(2)}`);
    }
  }
});

test('hills pull at the car, but it pulls away uphill and stands still by itself', () => {
  const drive = (slope, input, seconds) => {
    const car = Object.assign(createCarState(), { pitch: Math.atan(slope) });
    for (let i = 0; i < seconds * 60; i++) updateCar(car, { ...idle, ...input }, tuning, 1 / 60);
    return car.speed;
  };
  const [up, flat, down] = [0.22, 0, -0.22].map((slope) => drive(slope, { throttle: 1 }, 3));
  assert.ok(up > 10 && up < flat && flat < down, `${up} ${flat} ${down}`);
  for (const slope of [0.22, -0.22]) assert.equal(drive(slope, {}, 3), 0);
});

test('a slide that slows down in a bend goes on when the throttle comes back', () => {
  const car = Object.assign(createCarState(), { speed: 12 });
  drive(car, 1, { steer: 1, handbrake: true });
  assert.ok(car.speed < tuning.drift.minSpeed && degrees(car) > 15, `${car.speed} m/s, angle ${degrees(car)}`);
  drive(car, 1.5, { throttle: 1, steer: 1 });
  assert.ok(car.speed > tuning.drift.minSpeed && degrees(car) > 30, `${car.speed} m/s, angle ${degrees(car)}`);
});

test('a car pulling away grips the road and never turns on the spot', () => {
  const car = createCarState();
  while (car.speed < tuning.drift.minSpeed - 0.5) {
    drive(car, 1 / 60, { throttle: 1, steer: 1, handbrake: true });
    assert.equal(car.looseness, 0);
    assert.ok(Math.abs(car.turnRate) * tuning.grip.slowTurnRadius <= car.speed + 0.1);
  }
});

test('nitro bends a slide further into the turn and keeps its angle', () => {
  const [plain, boosted] = [false, true].map((nitro) => {
    const car = startDrift();
    drive(car, 0.5, { throttle: 1, steer: 0.6 });
    car.nitro = 1;
    const from = car.travel;
    drive(car, 1.5, { throttle: 1, steer: 0.6, nitro });
    return { turned: car.travel - from, angle: degrees(car), speed: car.speed };
  });
  assert.ok(boosted.turned > plain.turned * 1.15, `${boosted.turned} and ${plain.turned}`);
  assert.ok(boosted.speed > plain.speed);
  assert.ok(Math.abs(boosted.angle - plain.angle) < 4);
});
