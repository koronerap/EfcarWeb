import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRightHand } from '../src/cabin/right-hand.js';
import { createSteering, shareAt } from '../src/game/steering.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [{ steeringWheel }, cockpit] = await Promise.all(['car', 'cockpit'].map(read));
const { wheel } = cockpit;
const STEP = 1 / 60;
const degrees = (angle) => (angle * 180) / Math.PI;

function turn(steering, target, seconds, look = () => {}) {
  for (let time = 0; time < seconds; time += STEP) {
    const before = steering.angle;
    steering.update(target, steeringWheel, wheel, STEP);
    look(degrees(steering.angle - before));
  }
}

test('the wheel turns all the way to the stop, but never jumps there', () => {
  const steering = createSteering();
  let fastest = 0;
  turn(steering, 1, 1.5, (step) => (fastest = Math.max(fastest, Math.abs(step))));
  assert.ok(Math.abs(degrees(steering.angle) - steeringWheel.lockDegrees) < 5, `${degrees(steering.angle)}`);
  assert.ok(fastest <= steeringWheel.degreesPerSecond * STEP + 1e-6);
  turn(steering, 0, 1.5);
  assert.ok(Math.abs(degrees(steering.angle)) < 5);
});

test('on a fast road the wheel turns less', () => {
  assert.equal(shareAt(0, steeringWheel), 1);
  assert.ok(shareAt(14, steeringWheel) < 0.3);
  assert.equal(shareAt(50, steeringWheel), steeringWheel.leastShare);
});

test('the hands take turns, stay on their own side and come back to rest', () => {
  const steering = createSteering();
  const { left, right } = steering.hands;
  for (const target of [1, -1, 0]) {
    const before = [left.moves, right.moves];
    turn(steering, target, 2, () => {
      assert.ok(left.arrived === 1 || right.arrived === 1, 'one hand is always on the wheel');
      for (const { up } of [left, right]) assert.ok(degrees(up) <= wheel.up + 1e-6 && degrees(up) >= -wheel.down - 1e-6);
    });
    const [byLeft, byRight] = [left.moves - before[0], right.moves - before[1]];
    assert.ok(byLeft > 0 && byRight > 0 && Math.abs(byLeft - byRight) <= 2, `${byLeft} and ${byRight}`);
  }
  turn(steering, 0, 1);
  for (const { up } of [left, right]) assert.ok(Math.abs(degrees(up)) <= wheel.restWithin + 1);
});

test('a hand that is alone throws the wheel into a fast turn and catches it', () => {
  const steering = createSteering();
  const { left, right } = steering.hands;
  steering.rightBusy = true;
  const ways = new Set();
  turn(steering, 1, 0.4);
  turn(steering, -1, 2, () => ways.add(left.way));
  assert.ok(ways.has('free'));
  assert.equal(left.way, 'grip');
  assert.equal(right.moves, 0);
});

test('a hand that is alone pushes a slower wheel around with its palm, never with a twisted grip', () => {
  const steering = createSteering();
  const { left } = steering.hands;
  steering.rightBusy = true;
  let palm = 0;
  for (let target = 0; target < 1; target += STEP / 1.5) {
    turn(steering, target, STEP, () => {
      if (left.way === 'palm') palm++;
      const slack = steeringWheel.degreesPerSecond * wheel.moveSeconds;
      if (left.way === 'grip') assert.ok(degrees(left.up) > -wheel.alone.down - slack && degrees(left.up) < wheel.alone.up + slack);
    });
  }
  assert.ok(palm > 20, `${palm}`);
  steering.rightBusy = false;
  turn(steering, 0, 2);
  assert.equal(left.way, 'grip');
});

test('the right hand stays on the handbrake until the slide is over', () => {
  const hand = createRightHand();
  const drive = (car, handbrake, seconds) => {
    for (let time = 0; time < seconds; time += STEP) hand.update({ gear: 2, ...car }, handbrake, cockpit, STEP);
  };
  drive({ looseness: 0 }, false, 0.2);
  assert.equal(hand.tool, 'wheel');
  drive({ looseness: 1 }, true, 0.3);
  assert.ok(hand.pull > 0.9);
  drive({ looseness: 1, gear: 3 }, false, 3);
  assert.equal(hand.tool, 'handbrake');
  assert.ok(hand.pull < 0.05);
  drive({ looseness: 0, gear: 3 }, false, 0.5);
  assert.equal(hand.tool, 'wheel');
});
