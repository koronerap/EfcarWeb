import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRun, updateRun } from '../src/game/run.js';
import { pointAt } from '../src/game/track.js';
import { chainPay, createRoute, eventPay, goalsReached, measures, nearestSpot } from '../src/town/events.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';
import { driveEvent, events, map, scoring, town } from './helpers/event-driver.js';

const names = Object.keys(events.list);
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const routes = Object.fromEntries(names.map((name) => [name, createRoute(town, events.list[name], events.road)]));
const readModels = async (file) => {
  const glb = await readFile(new URL(`../src/assets/sets/${file}.glb`, import.meta.url));
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
};

test('every event is complete', async () => {
  const models = (await readModels('events')).nodes.map(({ name }) => name);
  for (const model of ['roadBarrier', 'gateLeg', 'gateBanner']) assert.ok(models.includes(model), model);
  for (const name of names) {
    const { type, goals, money } = events.list[name];
    assert.ok(measures[type] && events.colors[type] && models.includes(`${type}Sign`), name);
    assert.equal(goals.length, money.length);
    assert.deepEqual([...goals].sort((a, b) => a - b), goals);
    for (const texts of [en, tr]) assert.ok(texts[`event${capital(name)}`] && texts[`task${capital(type)}`], name);
  }
  assert.throws(() => createRoute(town, { route: 'nowhere 1 2' }, events.road), /nowhere/);
});

test('a route turns from one street into the next without a jump', () => {
  const { samples, start, finish, width } = routes.oldStreets;
  const steps = samples.slice(1).map(({ x, z }, i) => Math.hypot(x - samples[i].x, z - samples[i].z));
  assert.ok(Math.min(...steps) > 1.8 && Math.max(...steps) < 2.05, `${Math.min(...steps)} to ${Math.max(...steps)}`);
  assert.ok(Math.max(...samples.map(({ curvature }) => Math.abs(curvature))) < 2 / width);
  const [from, to] = events.list.oldStreets.route.split(', ').map((part) => part.split(' '));
  const roads = [from, to].map(([name]) => town.roads.find((road) => road.name === name));
  [[start, roads[0], from[1]], [finish, roads[1], to[2]]].forEach(([along, road, metre]) => {
    const [a, b] = [pointAt(routes.oldStreets, along), road.samples[Math.round(metre / road.step)]];
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 2.5, road.name);
  });
});

test('starts keep away from each other', () => {
  const starts = names.map((name) => pointAt(routes[name], routes[name].start));
  starts.forEach((a, i) => starts.slice(i + 1).forEach((b, k) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > events.startNear * 2, `${names[i]} and ${names[i + 1 + k]}`)));
});

for (const name of names) {
  test(`${name}: can be won and the barriers leave no way out`, (t) => {
    const event = events.list[name];
    const drives = [0, 2.5].map((outward) => driveEvent(name, { outward }));
    const values = drives.map(({ run }) => measures[event.type](run));
    t.diagnostic(`${values.map((value) => value.toFixed(1)).join(' and ')} of ${event.goals.join(', ')}`);
    for (const { run, widest } of drives) {
      assert.ok(run.finished);
      assert.ok(widest < 0.8, `${widest.toFixed(2)} m past the edge`);
    }
    assert.ok(goalsReached(event, Math.max(...values)) >= 1);
    // Someone who never turns in runs into every wall there is.
    for (const steer of [0.12, -0.12, 0.03, -0.03]) {
      const { widest } = driveEvent(name, { change: () => ({ throttle: 1, brake: 0, steer, handbrake: false, nitro: true }), seconds: 25 });
      assert.ok(widest < 0.8, `${widest.toFixed(2)} m past the edge`);
    }
  });

  test(`${name}: the finish gate and the barriers have room`, async () => {
    const region = await readModels(map.roads[events.list[name].route.split(' ')[0]].region);
    const { route, closed } = driveEvent(name, { seconds: 0 });
    const legs = [1, -1].map((side) => pointAt(route, route.finish, side * (route.width / 2 + events.gate.beside)));
    for (const node of region.nodes) {
      if (node.mesh === undefined) continue;
      const [x, , z] = node.translation;
      for (const leg of legs) assert.ok(Math.hypot(leg.x - x, leg.z - z) > 1.9, `${region.meshes[node.mesh].name} at the gate`);
    }
    closed.barriers.forEach((a, i) => closed.barriers.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1.7, `barriers at ${a.x.toFixed()} ${a.z.toFixed()}`)));
  });
}

// Spreads from the start over everything a car could reach.
test('no gap in the barriers is wide enough for a car', () => {
  const CELL = 0.75;
  for (const name of names) {
    const { route, closed } = driveEvent(name, { seconds: 0 });
    const walls = closed.walls.map(({ a, b }) => [a, b]);
    const crosses = (p, q) => walls.some(([a, b]) => {
      if (Math.abs(a[0] - p[0]) > 16 || Math.abs(a[1] - p[1]) > 16) return false; // No piece is longer.
      const side = (o, d, e) => Math.sign((d[0] - o[0]) * (e[1] - o[1]) - (d[1] - o[1]) * (e[0] - o[0]));
      return side(a, b, p) !== side(a, b, q) && side(p, q, a) !== side(p, q, b);
    });
    const begin = pointAt(route, route.start);
    const seen = new Set(['0,0']);
    const open = [[0, 0]];
    while (open.length) {
      const [i, k] = open.pop();
      const from = [begin.x + i * CELL, begin.z + k * CELL];
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${i + di},${k + dk}`;
        const to = [from[0] + di * CELL, from[1] + dk * CELL];
        // The middle of a car stays most of its half width off the kerb.
        if (seen.has(key) || town.distance(...to) > -0.7 || crosses(from, to)) continue;
        seen.add(key);
        open.push([i + di, k + dk]);
      }
    }
    const reached = seen.size * CELL ** 2;
    const most = (route.lap || route.length) * route.width;
    assert.ok(reached > most * 0.7 && reached < most * 1.03, `${name}: ${reached.toFixed()} of ${most.toFixed()} square metres`);
  }
});

test('laps around a closed road have no barrier across them', () => {
  const { route, closed } = driveEvent('square', { seconds: 0 });
  assert.ok(route.lap > 0 && route.finish - route.start > route.lap * 2);
  for (const { x, z } of closed.barriers) {
    const nearest = Math.min(...route.samples.map((sample) => Math.hypot(sample.x - x, sample.z - z)));
    assert.ok(nearest > route.width / 2 - 1, `barrier at ${x.toFixed()} ${z.toFixed()}`);
  }
});

test('goals pay once in full and a share after that', () => {
  const event = { goals: [1, 2, 3], money: [100, 200, 300] };
  assert.equal(goalsReached(event, 2.5), 2);
  assert.equal(eventPay(event, 0, 0, 0.5), 0);
  assert.equal(eventPay(event, 2, 0, 0.5), 300);
  assert.equal(eventPay(event, 3, 2, 0.5), 450);
  assert.equal(eventPay(event, 1, 3, 0.5), 50);
});

test('free drifting pays by the chain, but not after a crash', () => {
  const drift = (seconds, last) => {
    const run = createRun();
    for (let time = 0; time < seconds; time += 1 / 60) updateRun(run, { scoreRate: 1, impact: 0, gap: 9 }, {}, scoring, 1 / 60);
    for (let i = 0; i < 300 && !run.lastChain; i++) updateRun(run, { scoreRate: 0, impact: last, gap: 9 }, {}, scoring, 1 / 60);
    return run;
  };
  const ended = drift(12, 0);
  assert.equal(ended.lastChain.crashed, false);
  assert.ok(Math.abs(ended.lastChain.score - ended.score) < 1e-6);
  assert.equal(ended.chainScore, 0);
  assert.ok(chainPay(ended.lastChain.score, events.freeDrift) > 0);
  assert.equal(chainPay(100, events.freeDrift), 0);
  assert.equal(drift(12, scoring.hardHitSpeed + 1).lastChain.crashed, true);
  assert.equal(ended.finished, false);
});

test('a stuck car comes back to the middle of a road, looking the same way', () => {
  for (const heading of [0, 1.5, 3, 4.5]) {
    const spot = nearestSpot(town, { x: map.shore.length, z: 40, heading });
    assert.ok(town.distance(spot.x, spot.z) < -4);
    assert.ok(Math.cos(spot.heading - heading) >= 0);
  }
});
