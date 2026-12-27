// The cars and the people that move through the streets.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { findCrossings, findStops } from '../src/town/crossings.js';
import { createTown } from '../src/town/roads.js';
import { planStops } from '../src/town/signals.js';
import { createTraffic, overlap, planLanes } from '../src/town/traffic.js';

const json = async (path) => JSON.parse(await readFile(new URL(`../src/data/${path}.json`, import.meta.url)));
const [tuning, map, vehicles] = await Promise.all(['traffic', 'map', 'vehicles'].map(json));
const town = createTown(map);
const stops = planStops(findStops(findCrossings(town, map)));
const bodies = Object.entries(tuning.vehicles).flatMap(([name, count]) => Array.from({ length: count }, () => ({ name, ...vehicles[name].body })));
const lanes = [...planLanes(town, stops, tuning)];
const size = vehicles.coupe.body;
const [green, red] = [() => true, () => false];

// The same numbers in every run.
function dice(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
const start = (player, seed = 7) => {
  const traffic = createTraffic(town, bodies, lanes, tuning, dice(seed));
  traffic.update(player, 1e4, green, 0);
  return traffic;
};
const farAway = { x: 0, z: -5000, heading: 0, speed: 0, travel: 0, ...size };

test('every lane keeps a car on the road', () => {
  assert.equal(lanes.length, tuning.routes.length * 2);
  for (const [i, { places }] of lanes.entries()) {
    for (const { x, z, curvature } of places) assert.ok(town.distance(x, z) < -1.1 && Math.abs(curvature) < 0.25, `${tuning.routes[i >> 1]} at ${x.toFixed()} ${z.toFixed()}: ${town.distance(x, z).toFixed(2)} ${curvature.toFixed(2)}`);
  }
});

test('cars keep driving and do not run into each other', () => {
  for (const seed of [7, 99]) {
    const traffic = start(farAway, seed);
    const lights = (time) => ({ turn }) => Math.floor(time / 11) % 2 === turn;
    let touching = 0;
    for (let time = 0; time < 240; time += 1 / 30) {
      traffic.update(farAway, 1e4, lights(time), 1 / 30);
      traffic.cars.forEach((a, i) => traffic.cars.slice(i + 1).forEach((b) => (touching += Boolean(overlap(a, b)))));
    }
    for (const { metres, name } of traffic.cars) assert.ok(metres > 500, `${name} came only ${metres.toFixed()} metres`);
    assert.ok(touching < 30, `${touching} frames with cars in each other`);
  }
});

test('a car stops at a red light and goes on when it is green', () => {
  const traffic = start(farAway);
  for (let time = 0; time < 90; time += 1 / 30) traffic.update(farAway, 1e4, red, 1 / 30);
  // The road through the hills has no lights.
  const stopped = traffic.cars.filter(({ lane }) => lane.stops.length);
  assert.ok(stopped.length > 3 && stopped.every(({ speed }) => speed < 0.1));
  for (let time = 0; time < 10; time += 1 / 30) traffic.update(farAway, 1e4, green, 1 / 30);
  assert.ok(stopped.filter(({ speed }) => speed > 1).length > stopped.length / 2);
});

test('a car drives around a player who stands there', () => {
  const [car] = start(farAway).cars;
  const { places } = car.lane;
  const at = places[Math.floor(car.along + 25) % places.length];
  const player = { ...farAway, x: at.x, z: at.z, heading: at.heading };
  const traffic = createTraffic(town, bodies.slice(0, 1), lanes, tuning, dice(7));
  traffic.update(player, 1e6, green, 0);
  Object.assign(traffic.cars[0], { lane: car.lane, along: car.along, x: car.x, z: car.z });
  const [other] = traffic.cars;
  for (let time = 0; time < 20; time += 1 / 30) {
    traffic.update(player, 1e6, green, 1 / 30);
    assert.ok(!overlap(player, other));
    assert.ok(town.distance(other.x, other.z) < -0.8);
  }
  assert.ok((other.x - player.x) * Math.sin(player.heading) + (other.z - player.z) * Math.cos(player.heading) > 5 || Math.hypot(other.x - player.x, other.z - player.z) > 20);
});

test('a car sounds its horn behind a player who only creeps', () => {
  const traffic = createTraffic(town, bodies.slice(0, 1), lanes, tuning, dice(7));
  traffic.update(farAway, 1e4, green, 0);
  const [car] = traffic.cars;
  const at = car.lane.places[Math.floor(car.along + 12) % car.lane.places.length];
  const player = { ...farAway, x: at.x, z: at.z, heading: at.heading };
  car.speed = 0;
  const { along, lane, x, z, heading } = car;
  traffic.update(player, 1e4, green, 0);
  Object.assign(car, { along, lane, x, z, heading, speed: 0 });
  for (let time = 0; time < 12 && !car.honks; time += 1 / 30) {
    player.x += (Math.sin(at.heading) * 0.6) / 30;
    player.z += (Math.cos(at.heading) * 0.6) / 30;
    traffic.update(player, 1e4, green, 1 / 30);
    assert.ok(!overlap(player, car));
  }
  assert.ok(car.honks);
});

test('a hit pushes both cars apart and the other one drives on later', () => {
  const traffic = start(farAway);
  const [car] = traffic.cars;
  const player = { ...farAway, x: car.x - Math.sin(car.heading) * 3.6, z: car.z - Math.cos(car.heading) * 3.6, heading: car.heading, travel: car.heading, speed: 25 };
  const { impact, contact } = traffic.meet(player, size);
  assert.ok(impact > 3 && contact);
  assert.ok(player.speed < 25 && player.speed > 5);
  assert.ok(!traffic.meet({ ...player }, size).impact);
  for (let time = 0; time < 20; time += 1 / 30) {
    traffic.update(farAway, 1e4, green, 1 / 30);
    if (car.free) assert.ok(town.distance(car.x, car.z) < 0.5);
  }
  assert.ok(!car.free && car.metres > 20);
});

test('a car that is pushed into another one hits it instead of driving through', () => {
  for (const [turn, speed] of [[0, 20], [0.3, 30], [Math.PI / 2, 15]]) {
    const traffic = start(farAway);
    const [a, b] = traffic.cars;
    // A straight piece without a junction.
    const lane = lanes[8];
    const along = lane.places.findIndex((_, i) => i > 40 && lane.places.slice(i - 10, i + 30).every(({ curvature, x, z }) => Math.abs(curvature) < 0.02 && town.distance(x, z) > -4));
    Object.assign(a, { ...lane.places[along], lane, along });
    Object.assign(b, { speed: 0, x: a.x + Math.sin(a.heading + turn) * 7, z: a.z + Math.cos(a.heading + turn) * 7, heading: a.heading, lane: a.lane, along: a.along + 7 });
    a.free = { x: Math.sin(a.heading + turn) * speed, z: Math.cos(a.heading + turn) * speed, spin: 0, rest: 1 };
    const place = { x: b.x, z: b.z };
    let deepest = 0;
    for (let time = 0; time < 3; time += 1 / 60) {
      traffic.update(farAway, 1e4, red, 1 / 60);
      deepest = Math.max(deepest, overlap(a, b)?.depth ?? 0);
    }
    assert.ok(traffic.takeHits()[0].speed > 3);
    assert.ok(deepest < 0.05, `${deepest} metres in each other`);
    assert.ok(Math.hypot(b.x - place.x, b.z - place.z) > 0.4);
  }
});

test('hit cars steer back to their lanes without jumps, whichever way they face', () => {
  for (const turned of [0.6, 1.6, 2.6, 3.1, -1.2, -2.2]) {
    const traffic = createTraffic(town, bodies.slice(0, 1), lanes, tuning, dice(11));
    traffic.update(farAway, 1e4, green, 0);
    const [car] = traffic.cars;
    car.heading += turned;
    car.speed = 0;
    let time = 0;
    for (; time < 40 && (time < 1 || car.isAstray || car.back); time += 1 / 30) {
      const { heading, steer, x, z } = car;
      traffic.update(farAway, 1e4, green, 1 / 30);
      assert.ok(Math.abs(Math.sin(car.heading - heading)) < 0.08 && Math.abs(car.steer - steer) < 0.04 && Math.hypot(car.x - x, car.z - z) < 0.5);
    }
    assert.ok(time < 25, `${turned}: still lost after ${time.toFixed()} seconds`);
  }
});
