import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountdown, secondsFor, wayLength } from '../src/story/countdown.js';

const rules = { hurryFrom: 3, overSeconds: 1 };

test('the time follows from the way', () => {
  assert.equal(wayLength([[0, 0], [3, 4], [3, 10]]), 11);
  assert.ok(Math.abs(secondsFor(500, { averageKmh: 60, extraSeconds: 5 }) - 35) < 1e-9);
});

test('the clock slows down with the game', () => {
  const [normal, slow] = [1, 0.5].map((pace) => {
    const clock = createCountdown(20, rules);
    for (let i = 0; i < 100; i++) clock.update({ speed: 10 }, 0.1 * pace, 0.1);
    return clock;
  });
  assert.ok(Math.abs(normal.left - 10) < 1e-6 && Math.abs(slow.left - 15) < 1e-6);
  assert.ok(Math.abs(normal.driven - 100) < 1e-6);
});

test('it ticks in the last seconds, runs out and asks once for a new start', () => {
  const clock = createCountdown(5, rules);
  let ticks = 0;
  let time = 0;
  let step = {};
  for (; !step.again; time += 0.05) {
    assert.ok(time < 10);
    step = clock.update({ speed: 0 }, 0.05, 0.05);
    if (step.tick) ticks += 1;
    assert.equal(clock.hurry, clock.left <= rules.hurryFrom);
  }
  assert.equal(ticks, rules.hurryFrom);
  assert.ok(clock.isOver && Math.abs(time - 6) < 0.15);
});
