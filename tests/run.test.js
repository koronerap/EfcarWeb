import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCarState, updateCar } from '../src/game/driving.js';
import { createRun, updateRun } from '../src/game/run.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [driving, scoring] = await Promise.all(['driving', 'scoring'].map(read));
const dt = 1 / 60;

test('nitro is faster, runs out and refills by drifting', () => {
  const [plain, boosted] = [false, true].map((nitro) => {
    const car = Object.assign(createCarState(), { nitro: 1 });
    for (let i = 0; i < 180; i++) updateCar(car, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro }, driving, dt);
    return car;
  });
  assert.ok(boosted.speed > plain.speed + 8, `${boosted.speed} against ${plain.speed}`);
  assert.equal(boosted.nitro, 0);
  assert.equal(boosted.boosting, false);
  for (let i = 0; i < 180; i++) updateCar(boosted, { throttle: 1, brake: 0, steer: 0.6, handbrake: i < 20 }, driving, dt);
  assert.ok(boosted.nitro > 0.3);
});

test('nitro refills slowly without drifting, but never under a held button', () => {
  const fill = (nitro, seconds) => {
    const car = createCarState();
    let boosts = 0;
    for (let i = 0; i < seconds / dt; i++) {
      updateCar(car, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro }, driving, dt);
      boosts += car.boosting;
    }
    return { left: car.nitro, boosts };
  };
  const { refillSeconds, driftFillSeconds } = driving.nitro;
  assert.ok(Math.abs(fill(false, refillSeconds / 2).left - 0.5) < 0.01);
  assert.equal(fill(false, refillSeconds + 1).left, 1);
  assert.deepEqual(fill(true, 5), { left: 0, boosts: 0 });
  assert.ok(refillSeconds > driftFillSeconds * 3, 'drifting stays the way to get nitro');
});

test('a hard hit breaks the chain, a light scrape does not', () => {
  const run = createRun();
  const step = (impact) => updateRun(run, { scoreRate: 1, along: 0, impact, gap: 9 }, {}, scoring, dt);
  step(0);
  step(scoring.hardHitSpeed - 1);
  assert.equal(run.breaks, 0);
  step(scoring.hardHitSpeed + 1);
  assert.equal(run.breaks, 1);
});

test('sliding closer to the wall earns more, touching it earns no bonus', () => {
  const { gaps, multipliers, touchPenaltySeconds } = scoring.nearWall;
  const earn = (gap, run = createRun()) => {
    const before = run.score;
    updateRun(run, { scoreRate: 1, along: 0, impact: 0, gap }, {}, scoring, dt);
    return { run, points: run.score - before };
  };
  const plain = earn(gaps[0] + 1);
  assert.equal(plain.run.nearness, 0);
  gaps.forEach((limit, i) => {
    const { run, points } = earn(limit - 0.01);
    assert.equal(run.nearness, i + 1);
    assert.ok(Math.abs(points / plain.points - multipliers[i]) < 1e-9);
  });

  const { run } = earn(0);
  assert.equal(run.nearness, 0);
  assert.equal(earn(0.3, run).run.nearness, 0);
  for (let time = 0; time < touchPenaltySeconds; time += dt) earn(0.3, run);
  assert.equal(run.nearness, 5);
});

test('praise grows with the chain and starts over after a break', () => {
  const run = createRun();
  const step = (impact) => updateRun(run, { scoreRate: 1, along: 0, impact, gap: 9 }, {}, scoring, dt);
  for (let time = 0; time < scoring.praiseSeconds[1] + 0.1; time += dt) step(0);
  assert.equal(run.praise, 2);
  step(scoring.hardHitSpeed + 1);
  assert.equal(run.praise, 0);
});

test('things on the roof multiply the points and a wall shakes them off one by one', () => {
  const hit = { speed: 4, apartSeconds: 1 };
  const things = ['lamp', 'rug'];
  const slide = (run, seconds, impact = 0) => {
    const before = run.score;
    for (let i = 0; i < Math.round(seconds / dt); i++) updateRun(run, { scoreRate: 1, impact, gap: 9 }, { hit }, scoring, dt);
    return run.score - before;
  };
  const plain = slide(createRun(), 1);
  const run = createRun(things);
  assert.ok(Math.abs(slide(run, 1) - plain * 3) < 1e-6);
  slide(run, 0.2, hit.speed - 0.1);
  assert.equal(run.left.length, 2, 'a soft touch keeps everything');
  slide(run, 0.5, hit.speed);
  assert.deepEqual(run.left, ['rug'], 'one crash takes one thing');
  slide(run, 5, hit.speed);
  assert.deepEqual(run.left, []);
  assert.ok(slide(run, 0.1) > 0, 'the plant still counts');
  assert.deepEqual(things, ['lamp', 'rug']);
});
