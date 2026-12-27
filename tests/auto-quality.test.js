// The automatic quality, tried on computers that are only made of numbers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { chooseLevel, createTuner } from '../src/game/auto-quality.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [tuning, graphics] = await Promise.all(['autoQuality', 'graphics'].map(read));

// Plays for a while. `frameTime` gives the seconds of a frame at a scale.
function play(tuner, seconds, frameTime, workTime = () => 0.004) {
  const scales = [];
  let lower = 0;
  for (let time = 0; time < seconds; ) {
    const frame = frameTime(tuner.scale, time);
    if (tuner.frame(frame, workTime(tuner.scale))) lower++;
    if (scales.at(-1) !== tuner.scale) scales.push(tuner.scale);
    time += frame;
  }
  return { scales, lower };
}
const screen = (hertz, seconds) => Math.max(1 / hertz, seconds);

test('the levels are those of the settings', () => {
  assert.deepEqual(Object.keys(tuning.cost), Object.keys(graphics));
});

test('the start level fits the computer and does not jump', () => {
  const choose = (level, ms) => chooseLevel(level, ms / 1000, tuning);
  assert.deepEqual([5, 12, 15, 40, 200].map((ms) => choose('high', ms)), ['high', 'high', 'medium', 'low', 'low']);
  assert.equal(choose('low', 3), 'high');
  assert.equal(choose('low', 30), 'low');
  for (let ms = 1; ms < 60; ms += 0.5) {
    const level = choose('high', ms);
    const again = chooseLevel(level, (ms / 1000) * tuning.cost[level], tuning);
    assert.equal(again, level, `${ms} ms`);
  }
});

test('a fast computer keeps every pixel, whatever its screen', () => {
  for (const hertz of [60, 75, 144]) assert.deepEqual(play(createTuner(() => tuning), 90, () => 1 / hertz), { scales: [1], lower: 0 });
});

test('single long frames change nothing', () => {
  let n = 0;
  assert.deepEqual(play(createTuner(() => tuning), 60, () => (++n % 70 ? 1 / 60 : 0.15)).scales, [1]);
});

test('a slow graphics card gets fewer pixels until the frames are in time', () => {
  const tuner = createTuner(() => tuning);
  const card = (scale) => screen(60, 0.004 + 0.021 * scale * scale);
  const { lower } = play(tuner, 11, card);
  assert.ok(tuner.scale < 1 && card(tuner.scale) < 0.0187, `${tuner.scale}`);
  assert.equal(lower, 0);
  const { scales } = play(tuner, 240, card);
  assert.ok(scales.length < 12, `it changes ${scales.length} times in four minutes`);
});

test('the pixels come back when the street gets emptier', () => {
  const tuner = createTuner(() => tuning);
  play(tuner, 20, (scale) => screen(60, 0.024 * scale * scale));
  assert.ok(tuner.scale < 1);
  play(tuner, 120, (scale) => screen(60, 0.012 * scale * scale));
  assert.equal(tuner.scale, 1);
});

test('a card that is far too slow asks for a lower level', () => {
  assert.ok(play(createTuner(() => tuning), 20, (scale) => 0.05 * scale * scale).lower > 0);
});

test('pixels are kept where fewer do not help', () => {
  // A screen that shows 30 pictures a second, and a processor that is too slow.
  const calm = createTuner(() => tuning);
  assert.equal(play(calm, 40, () => 1 / 30).lower, 0);
  assert.equal(calm.scale, 1);
  const busy = createTuner(() => tuning);
  assert.ok(play(busy, 40, () => 1 / 30, () => 0.03).lower > 0);
  assert.equal(busy.scale, 1);
});
