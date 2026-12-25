import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SQUARE, findMarks } from '../src/town/road-marks.js';
import { town } from './helpers/event-driver.js';

const { asphalt } = JSON.parse(await readFile(new URL('../src/data/surfaces.json', import.meta.url), 'utf8'));

test('covers and mended spots lie whole on the road', () => {
  const { x0, z0, across, down, values } = findMarks(town, asphalt);
  const found = [0, 0];
  for (let i = 0; i < across * down * 2; i++) {
    const [x, z, , width] = values.slice(i * 4, i * 4 + 4);
    if (!width) continue;
    const layer = i < across * down ? 0 : 1;
    const square = i % (across * down);
    const reach = layer ? 2 : asphalt.coverRadius * 1.2;
    found[layer]++;
    assert.ok(Math.min(x, z) >= reach && Math.max(x, z) <= SQUARE - reach, 'inside its square');
    if (!layer) assert.ok(town.distance(x0 + (square % across) * SQUARE + x, z0 + Math.floor(square / across) * SQUARE + z) < -reach, 'away from the kerb');
  }
  assert.ok(found[0] > 50 && found[1] > 50, `${found}`);
});
