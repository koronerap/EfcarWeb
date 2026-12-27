import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rebind, repairKeys } from '../src/game/rebind.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const keys = { throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], handbrake: ['Space'] };
const isCode = (code) => typeof code === 'string';

test('a new key replaces the main one and keeps the others', () => {
  assert.deepEqual(rebind(keys, 'throttle', 'KeyI'), { ...keys, throttle: ['KeyI', 'ArrowUp'] });
  assert.deepEqual(rebind(keys, 'throttle', 'KeyW'), keys);
  assert.deepEqual(rebind(keys, 'throttle', 'ArrowUp').throttle, ['ArrowUp']);
  assert.deepEqual(keys.throttle, ['KeyW', 'ArrowUp']);
});

test('no key does two things and no action is left without a key', () => {
  assert.deepEqual(rebind(keys, 'handbrake', 'KeyW'), { throttle: ['Space', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], handbrake: ['KeyW'] });
  assert.deepEqual(rebind(keys, 'handbrake', 'ArrowUp'), { throttle: ['KeyW'], brake: ['KeyS', 'ArrowDown'], handbrake: ['ArrowUp'] });
});

test('saved keys are used only when they are sound', () => {
  const saved = rebind(keys, 'handbrake', 'KeyW');
  assert.deepEqual(repairKeys(JSON.parse(JSON.stringify(saved)), keys, isCode), saved);
  // An action added later takes its default.
  assert.deepEqual(repairKeys({ throttle: ['KeyI'] }, keys, isCode), { ...keys, throttle: ['KeyI'] });
  // Its default may belong to something else by now. The player's own keys stay.
  assert.deepEqual(repairKeys({ throttle: ['Space'], brake: ['KeyS'] }, keys, isCode), { throttle: ['Space'], brake: ['KeyS'], handbrake: ['KeyW'] });
  for (const broken of [null, 5, { throttle: [7] }, { throttle: ['Space'], brake: ['Space'] }]) assert.equal(repairKeys(broken, keys, isCode), undefined);
});

test('every graphics level has a name and the first is the full picture', async () => {
  const graphics = JSON.parse(await readFile(new URL('../src/data/graphics.json', import.meta.url), 'utf8'));
  for (const name of ['auto', ...Object.keys(graphics)]) for (const texts of [en, tr]) assert.ok(texts[`quality${name[0].toUpperCase()}${name.slice(1)}`], name);
  const [full, ...others] = Object.values(graphics);
  for (const setting of ['resolution', 'reflections', 'fog', 'rain']) assert.equal(full[setting], 1, setting);
  // Nothing is switched off in it, and no other level draws more.
  for (const [setting, value] of Object.entries(full)) {
    if (setting === 'fog') continue; // Thicker fog hides what lower levels leave out.
    assert.ok(value, setting);
    for (const other of others) assert.ok(other[setting] <= value, setting);
  }
});

test('both languages have the same texts', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(tr).sort());
});
