import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { autopilot } from '../src/game/autopilot.js';
import { createCarState, updateCar } from '../src/game/driving.js';
import { createRun, isPerfect, updateRun } from '../src/game/run.js';
import { STEP, createTrack, keepOnRoad, locate, pointAt } from '../src/game/track.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [driving, levels, scoring, showcase, vehicles] = await Promise.all(['driving', 'levels', 'scoring', 'showcase', 'vehicles'].map(read));
const dt = 1 / 60;
const drifter = (car, track, place) => autopilot(car, track, place, driving, showcase.driver);

function play(level, driver, seconds = 120) {
  const track = createTrack(level);
  const start = pointAt(track, 8);
  const car = Object.assign(createCarState(), { x: start.x, z: start.z });
  const run = createRun();
  let place = locate(track, car.x, car.z);
  let time = 0;
  let hits = 0;
  let widest = 0;
  for (; time < seconds && !run.finished; time += dt) {
    updateCar(car, driver(car, track, place), driving, dt);
    place = locate(track, car.x, car.z, place);
    const impact = keepOnRoad(car, track, place, driving.wall, vehicles.coupe.body, dt);
    if (impact > 1) hits++;
    widest = Math.max(widest, Math.abs(place.lateral));
    updateRun(run, { scoreRate: car.scoreRate, along: place.along, impact, gap: place.gap }, track, scoring, dt);
  }
  return { car, run, time, hits, widest };
}

for (const [name, level] of Object.entries(levels)) {
  test(`${name}: the road never touches itself`, () => {
    const { samples, width } = createTrack(level);
    const gap = (width + 26) / STEP;
    let closest = Infinity;
    samples.forEach((a, i) => {
      for (let j = i + Math.ceil(gap * 1.6); j < samples.length; j++) closest = Math.min(closest, Math.hypot(a.x - samples[j].x, a.z - samples[j].z));
    });
    assert.ok(closest > width + 16, `closest ${closest.toFixed(1)}`);
  });

  test(`${name}: one drift chain can reach the finish`, (t) => {
    const { run, time, hits } = play(level, drifter);
    t.diagnostic(`${time.toFixed(1)} s, score ${run.score.toFixed(0)}, breaks ${run.breaks}, rail hits ${hits}, chain ${run.longestChain.toFixed(1)} s`);
    assert.ok(isPerfect(run));
  });

  test(`${name}: full throttle without steering stays between the rails`, () => {
    const { widest, run } = play(level, () => ({ throttle: 1, brake: 0, steer: 0, handbrake: false }), 60);
    assert.ok(widest < level.width / 2 + driving.wall.railOffset);
    assert.ok(!isPerfect(run));
  });
}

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

test('a mistyped path is reported', () => {
  assert.throws(() => createTrack({ path: ['left 90'], width: 10, easing: 10 }), /left 90/);
});
