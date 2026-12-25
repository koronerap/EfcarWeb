import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createTutorial, lessons } from '../src/game/tutorial.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';
import { driveEvent } from './helpers/event-driver.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [missions, tuning] = await Promise.all(['missions', 'tutorial'].map(read));

// Drives the event of the chapter and lists where every hint came up. `change`
// alters the driver.
function drive(learned, change = (input) => input) {
  const shown = [];
  const made = [];
  const tutorial = createTutorial(learned, (name) => made.push(name));
  driveEvent(missions.chapters[tuning.chapter].event, {
    outward: 1.5,
    change: (input) => change(input, tutorial),
    watch(scene, dt) {
      tutorial.update(scene, tuning, dt);
      const { place, car, track } = scene;
      if (tutorial.hint && tutorial.hint !== shown.at(-1)?.name) shown.push({ name: tutorial.hint, along: place.along - track.start, scoring: car.scoreRate > 0 });
    },
  });
  return { shown, made, tutorial };
}

test('hints follow the player through the chapter, one after another', (t) => {
  const { shown, made } = drive([], (input, { hint, done }) => ({ ...input, nitro: hint === 'nitro' && !done }));
  t.diagnostic(shown.map(({ name, along }) => `${name} at ${along.toFixed(0)} m`).join(', '));
  const names = shown.map(({ name }) => name);
  assert.deepEqual(names, lessons.filter((name) => names.includes(name)));
  for (const name of ['throttle', 'drift', 'nitro']) assert.ok(names.includes(name), name);
  assert.deepEqual([...made].sort(), [...lessons].sort());
  const drift = shown.find(({ name }) => name === 'drift');
  assert.ok(!drift.scoring && drift.along < 120, 'the drift hint comes before the first bend');
});

test('a hint stays until its move is made', () => {
  const { shown, made } = drive([], (input) => ({ ...input, handbrake: false }));
  assert.equal(shown.at(-1).name, 'drift');
  assert.deepEqual(made, ['throttle']);
});

test('learned moves are not taught again', () => {
  assert.deepEqual(drive(lessons).shown, []);
  assert.deepEqual(new Set(drive(['throttle', 'drift', 'chain', 'nearWall']).shown.map(({ name }) => name)), new Set(['nitro']));
});

test('the taught chapter exists and every move has a text', () => {
  assert.ok(missions.chapters[tuning.chapter]);
  for (const name of lessons) for (const texts of [en, tr]) assert.ok(texts[`teach${name[0].toUpperCase()}${name.slice(1)}`], name);
});
