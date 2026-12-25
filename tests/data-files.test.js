import test from 'node:test';
import assert from 'node:assert/strict';
import { setValue } from '../scripts/data-files.mjs';

test('saving changes one value and keeps the rest', () => {
  const data = { a: { b: 1, c: 2 }, d: 'x' };
  setValue(data, ['a', 'b'], 5);
  assert.deepEqual(data, { a: { b: 5, c: 2 }, d: 'x' });
});

test('saving rejects unknown paths and other types', () => {
  assert.throws(() => setValue({ a: 1 }, ['b'], 1));
  assert.throws(() => setValue({ a: 1 }, ['__proto__', 'x'], 1));
  assert.throws(() => setValue({ a: 1 }, ['a'], 'text'));
});
