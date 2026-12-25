import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createChatter } from '../src/story/chatter.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [callers, events, sounds] = await Promise.all(['callers', 'events', 'sounds'].map(read));
const { talk } = callers.klod;
const road = { hit: false, step: 0, speed: 20, driven: 300, left: 300 };

function drive(chatter, now, seconds) {
  const said = [];
  for (let time = 0; time < seconds; time += 0.05) {
    const line = chatter.update({ ...road, ...now }, talk, 0.05);
    if (line) said.push(line.text);
  }
  return said;
}

test('Klod speaks at the start, when the car brakes and when it hits a wall', () => {
  assert.deepEqual(drive(createChatter(), { driven: 5 }, 3), ['klodReady']);
  assert.deepEqual(drive(createChatter(), { brake: true }, 3), ['klodWise']);
  assert.deepEqual(drive(createChatter(), { hit: true }, 0.05), ['klodExpected']);
  assert.deepEqual(drive(createChatter(), {}, 60), []);
  assert.deepEqual(drive(createChatter(), { brake: true, speed: 1 }, 10), [], 'not while reversing or standing');
});

test('a passed guess cuts in, and the last one has its own line', () => {
  const chatter = createChatter();
  drive(chatter, { brake: true }, 0.5);
  assert.deepEqual(drive(chatter, { passed: 'next' }, 0.05), ['klodHigher']);
  assert.deepEqual(drive(chatter, { passed: 'next' }, 0.05), ['klodHigher']);
  assert.deepEqual(drive(chatter, { passed: 'last' }, 0.05), ['klodKnew']);
});

test('everything a caller needs exists', () => {
  for (const [name, { voice, guess, talk: { rules } }] of Object.entries(callers)) {
    assert.ok(sounds.voice[voice], name);
    for (const key of [`name${voice[0].toUpperCase()}${voice.slice(1)}`, guess, ...Object.values(rules).flatMap(({ texts }) => texts)]) assert.ok(en[key] && tr[key], key);
    for (const texts of [en, tr]) assert.ok(texts[guess].includes('{points}'));
  }
  for (const { caller } of Object.values(events.list)) assert.ok(!caller || callers[caller], caller);
});
