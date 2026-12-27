import assert from 'node:assert/strict';
import test from 'node:test';
import { cabinWidth, createSkylight, splitAt, withoutLid, withoutWalls } from '../src/game/open-cabin.js';

// A level square of one metre at a height, seen from above, as two triangles.
const square = (y, x = 0) => [
  [[x, y, 0], [x, y, 1], [x + 1, y, 1]],
  [[x, y, 0], [x + 1, y, 1], [x + 1, y, 0]],
];

test('only the paint under the roof goes away', () => {
  const [lid, hood, roof] = [square(0.9), square(0.9, 1.5), square(1.3)];
  const shell = [...lid, ...hood, ...roof];
  assert.deepEqual(withoutLid(shell, createSkylight(shell)), [...hood, ...roof]);
});

test('what looks down or lies close to the glass stays', () => {
  const [[a, b, c]] = square(0.9);
  assert.equal(withoutLid([[a, c, b]], createSkylight(square(1.3))).length, 1);
  assert.equal(withoutLid(square(0.9), createSkylight(square(0.92))).length, 2);
});

test('a triangle on the edge of the roof is cut near the edge', () => {
  const kept = withoutLid(square(0.9), createSkylight(square(1.3, 0.3)));
  const reach = Math.max(...kept.flat().map(([x]) => x));
  assert.ok(reach > 0.25 && reach < 0.45, `${reach}`);
});

test('of a wall across the cabin only the pillars stay', () => {
  const wall = [
    [[-0.7, 1, 0], [0.7, 1, 0], [0.7, 1.3, 0]],
    [[-0.7, 1, 0], [0.7, 1.3, 0], [-0.7, 1.3, 0]],
  ];
  const corners = withoutWalls(wall, () => 0.7).flat();
  assert.ok(corners.every(([x]) => Math.abs(x) > 0.6 && Math.abs(x) <= 0.7), 'nothing in the middle');
  assert.ok([-1, 1].every((side) => corners.some(([x]) => x === side * 0.7)), 'both pillars');
  assert.deepEqual(withoutWalls(wall, () => -Infinity), wall, 'below the windows all stays');
  assert.deepEqual(withoutWalls(square(1), () => 0.7), square(1), 'so do floor and roof');
});

test('a wall under the side windows is opened too, but not one under the rear window', () => {
  const aside = (y) => (y > 0.9 && y < 1.3 ? 0.7 : -Infinity);
  const width = cabinWidth(aside, (z) => z > -1);
  assert.equal(width(1, 0), 0.7);
  assert.equal(width(0.4, 0), 0.7);
  assert.equal(width(1.4, 0), -Infinity, 'nothing above the windows');
  assert.equal(width(0.4, -1.5), -Infinity);
});

test('triangles are cut in two along a line and lose nothing', () => {
  const area = (triangles) => triangles.reduce((sum, [a, b, c]) => sum + Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2, 0);
  const [front, rear] = splitAt(square(1), 0.3);
  assert.ok(Math.abs(area(front) - 0.7) < 1e-9 && Math.abs(area(rear) - 0.3) < 1e-9);
  assert.ok(front.flat().every(([, , z]) => z >= 0.3 - 1e-9) && rear.flat().every(([, , z]) => z <= 0.3 + 1e-9));
  assert.deepEqual(splitAt(square(1), Infinity), [[], square(1)]);
});
