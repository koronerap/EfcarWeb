import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createLightning, flashAt } from '../src/game/lightning.js';

const { lightning: tuning } = JSON.parse(await readFile(new URL('../src/data/sky.json', import.meta.url), 'utf8'));

function watch(storm, seconds) {
  const lightning = createLightning();
  const flashes = [];
  let thunders = 0;
  let before = 0;
  for (let time = 0; time < seconds; time += 1 / 60) {
    const { flash, thunder } = lightning.update(storm, tuning, 1 / 60);
    if (flash > 0 && before === 0) flashes.push(time);
    before = flash;
    if (thunder) thunders++;
  }
  return { flashes, thunders };
}

test('it flashes only in a storm, with room between two strikes', () => {
  assert.equal(watch(tuning.startsAt - 0.1, 200).flashes.length, 0);
  const { flashes, thunders } = watch(1, 300);
  assert.ok(flashes.length > 10);
  flashes.slice(1).forEach((time, i) => assert.ok(time - flashes[i] >= tuning.leastSeconds - 0.1));
  assert.ok(Math.abs(thunders - flashes.length) <= 1);
});

test('a strike has at most two bright moments', () => {
  let peaks = 0;
  for (let i = 1; i < 199; i++) if (flashAt(i / 200) > flashAt((i - 1) / 200)) peaks++;
  assert.ok(peaks <= 1); // Besides the one it begins with.
  assert.equal(flashAt(1), 0);
});
