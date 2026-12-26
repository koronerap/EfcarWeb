import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { plan } from '../src/story/mission.js';
import { createSearch } from '../src/story/search.js';
import { createGuide } from '../src/town/guide.js';
import { createTown } from '../src/town/roads.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [missions, story, map, characters, sounds] = await Promise.all(['missions', 'story', 'map', 'characters', 'sounds'].map(read));
const { search: rules, chapters } = missions;
const numbers = (text) => text.split(' ').map(Number);

// Where the person of a place stands in the town.
function spotOf({ place, at: [left, ahead] }) {
  const [x, z, degrees] = numbers(story.places[place].spot);
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)];
  return { x: x + left * cos + ahead * sin, z: z - left * sin + ahead * cos };
}
const spots = Object.fromEntries(Object.entries(rules.places).map(([name, place]) => [name, spotOf(place)]));
const [name] = Object.keys(spots);
const start = () => createSearch({ [name]: spots[name] }, missions, () => 1);
const inside = () => {
  const [x, z] = numbers(rules.places[name].circle);
  return { x, z, speed: 15 };
};

function drive(search, now, seconds) {
  const happened = [];
  for (let time = 0; time < seconds; time += 0.1) happened.push(...Object.entries(search.update(now, 0.1)).filter(([, value]) => value));
  return happened;
}

test('only a drift inside the circle tells the direction, and it fades again', () => {
  const search = start();
  assert.equal(search.hint(inside()), 'listen');
  assert.deepEqual(drive(search, { ...inside(), drifting: false }, 5), []);
  assert.deepEqual(drive(search, { x: 1e4, z: 0, speed: 15, drifting: true }, 5), []);
  const heard = drive(search, { ...inside(), drifting: true }, rules.slideSeconds + rules.every * 2 + 0.3);
  assert.deepEqual(heard, Array(3).fill(['heard', name]));
  const { x, z } = search.sign;
  assert.deepEqual({ x, z }, spots[name]);
  assert.equal(search.hint(inside()), undefined, 'learned');
  drive(search, { ...inside(), drifting: false }, rules.signSeconds + 0.2);
  assert.equal(search.sign, undefined);
});

test('whoever stops beside the person talks once and has found the place', () => {
  const beside = { ...spots[name], speed: 0 };
  assert.deepEqual(drive(start(), { ...beside, busy: true }, 5), [], 'not during a call');
  assert.deepEqual(drive(start(), { ...beside, speed: rules.stopSpeed + 1 }, 5), [], 'not while driving past');
  const search = start();
  assert.equal(search.hint(beside), 'stopHere');
  const { talk } = rules.places[name];
  const happened = [];
  for (let time = 0; !happened.some(([what]) => what === 'found'); time += 0.1) {
    assert.ok(time < 30);
    happened.push(...drive(search, beside, 0.1));
  }
  assert.deepEqual(happened, [...talk.map((line) => ['line', line]), ['found', name]]);
});

test('the eighth chapter looks in two places in any order, then in the third, then drives to the flat', () => {
  const [[first, second], [third]] = chapters.eighth.search;
  const done = Object.keys(chapters).slice(0, 7);
  const next = (...found) => {
    const { search, goal, call } = plan({ done, read: [], events: {}, seen: ['eighth', ...found] }, missions);
    assert.equal(call, false);
    return [search, goal];
  };
  assert.deepEqual(next(), [[first, second], undefined]);
  assert.deepEqual(next(second), [[first], undefined]);
  assert.deepEqual(next(first), [[second], undefined]);
  assert.deepEqual(next(second, first), [[third], undefined]);
  assert.deepEqual(next(first, second, third), [[], chapters.eighth.goal]);
  assert.deepEqual(plan({ done, read: [], seen: [] }, missions).search, [], 'not before the call');
});

test('every place can be reached by car and refers to things that exist', () => {
  const town = createTown(map);
  const find = createGuide(town);
  const spawn = town.spawn;
  for (const [place, { circle, who, pose, expression, sound, talk }] of Object.entries(rules.places)) {
    const [x, z, radius] = numbers(circle);
    const spot = spots[place];
    const away = Math.hypot(spot.x - x, spot.z - z);
    assert.ok(away < radius - 8 && away > radius * 0.25, `${place} is in its circle, but not in the middle: ${away.toFixed(0)}`);
    // Somewhere on the road the car can stop close enough.
    let near = Infinity;
    for (let dx = -12; dx <= 12; dx++) for (let dz = -12; dz <= 12; dz++) if (town.distance(spot.x + dx, spot.z + dz) < -1.3) near = Math.min(near, Math.hypot(dx, dz));
    assert.ok(near < rules.near - 2, `${place} is ${near.toFixed(1)} m from the road`);
    assert.ok(find(spawn, { x, z }).length > 2);
    assert.ok(characters.cast[who] && characters.poses[pose] && characters.expressions[expression] && sounds.cues[sound], place);
    for (const line of talk) {
      const [speaker, text] = line.split(' ');
      assert.ok(sounds.voice[speaker] && en[text] && tr[text], line);
    }
    const title = `search${place[0].toUpperCase()}${place.slice(1)}`;
    for (const key of [title, `${title}Line`]) assert.ok(en[key] && tr[key], key);
  }
  for (const { search = [] } of Object.values(chapters)) for (const place of search.flat()) assert.ok(rules.places[place], place);
  assert.ok(rules.stopWithin > rules.near && rules.stopSpeed > 0);
});
