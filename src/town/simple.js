// Simpler versions of the models for far away. They leave out what is smaller than an
// error in metres, and use the corners of the full model, so only their triangles differ.
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const LAMP = 0.01; // Metres a lamp may change. It shines further than its size can be seen.
const WORTH = 3000; // Triangles a version has to save in all its places together.

export const isWorth = (corners, places) => (corners / 3) * places >= WORTH;

// `index` and `position` are plain arrays, and `pieces` the parts of the model in the order
// of the index: { count, isKept, isBright } with the length of each. A kept part never
// changes, and a bright one loses no lamps. A leafy one has leaves of two triangles, and keeps
// the share of them that `leaves` tells for every error. Returns { index, levels: [{ error, start, count }] }
// with the versions one after another behind the full model, in no more than `room`.
const LEAF = 6; // Corners of a leaf.
const pick = (part, share) => part.filter((_, i) => (Math.floor(i / LEAF) * 0.618034) % 1 < share);

export async function simplify({ index, position, pieces, errors, leaves = [], places, room }) {
  await MeshoptSimplifier.ready;
  let last = { start: 0, count: index.length };
  const levels = [];
  const lists = [];
  // Every version starts from the one before, which is faster.
  let parts = [];
  for (let i = 0, from = 0; i < pieces.length; from += pieces[i++].count) parts.push(index.subarray(from, from + pieces[i].count));
  const whole = parts;
  for (const [n, error] of errors.entries()) {
    const next = parts.map((part, i) => {
      const { isKept, isBright, isLeafy } = pieces[i];
      if (isLeafy) return pick(whole[i], leaves[n] ?? 1);
      if (isKept || !part.length) return part;
      const flags = ['ErrorAbsolute', 'Permissive', ...(isBright ? [] : ['Prune'])];
      return MeshoptSimplifier.simplify(part, position, 3, 0, isBright ? Math.min(error, LAMP) : error, flags)[0];
    });
    const count = next.reduce((sum, { length }) => sum + length, 0);
    const start = last.start + last.count;
    if (!isWorth(last.count - count, places) || start + count > room) continue;
    last = { error, start, count };
    levels.push(last);
    lists.push(...next);
    parts = next;
  }
  const result = new Uint32Array(lists.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const list of lists) {
    result.set(list, at);
    at += list.length;
  }
  return { index: result, levels };
}

// The simplest version whose error is not larger than this.
export const levelWithin = (levels, metres) => levels.findLastIndex(({ error }) => error <= metres);
