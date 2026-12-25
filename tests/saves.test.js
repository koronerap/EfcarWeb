import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaves, nextChapter } from '../src/story/saves.js';

function useStorage(saves) {
  const values = saves === undefined ? {} : { 'efcar.saves': typeof saves === 'string' ? saves : JSON.stringify(saves) };
  globalThis.localStorage = { getItem: (key) => values[key] ?? null, setItem: (key, value) => (values[key] = value) };
}

test('a saved game comes back after a reload', () => {
  useStorage();
  let time = 1;
  const saves = createSaves(3, ['a', 'b'], () => time++);
  assert.equal(saves.last, -1);
  saves.create(1);
  saves.markSeen(1, 'a');
  saves.markDone(1, 'a');
  saves.earn(1, 150);
  saves.earn(1, 20);
  saves.markEvent(1, 'race', 12.5, 2);
  saves.markEvent(1, 'race', 9, 1);
  assert.equal(saves.slots[1].money, 170);
  assert.deepEqual(saves.slots[1].events.race, { best: 12.5, reached: 2 });
  const again = createSaves(3, ['a', 'b']);
  assert.equal(again.last, 1);
  assert.equal(again.firstEmpty, 0);
  assert.deepEqual(again.slots[1], saves.slots[1]);
  assert.equal(nextChapter(again.slots[1], ['a', 'b']), 'b');
});

test('a finished story continues once a chapter is added', () => {
  useStorage();
  const saves = createSaves(3, ['a']);
  saves.create(0);
  saves.markDone(0, 'a');
  assert.equal(nextChapter(saves.slots[0], ['a']), undefined);
  assert.equal(nextChapter(createSaves(3, ['a', 'b']).slots[0], ['a', 'b']), 'b');
});

test('deleting the last played game falls back to the one before', () => {
  useStorage();
  let time = 1;
  const saves = createSaves(3, ['a'], () => time++);
  saves.create(2);
  saves.create(0);
  saves.remove(0);
  assert.equal(saves.last, 2);
  saves.remove(2);
  assert.equal(saves.last, -1);
});

test('damaged saves do not stop the game', () => {
  for (const broken of ['{oops', { slots: 5, last: 9 }, { slots: [7, { done: 'x', money: -5, events: { a: 'y', b: { best: 1 } } }], last: 0 }, null]) {
    useStorage(broken);
    const saves = createSaves(3, ['a']);
    assert.equal(saves.slots.length, 3);
    for (const save of saves.slots) if (save) assert.deepEqual([save.done, save.seen, save.money, save.events], [[], [], 0, {}]);
  }
});
