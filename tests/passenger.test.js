import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createChatter } from '../src/story/chatter.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [passengers, characters, sounds, interiors, story, events] = await Promise.all(['passengers', 'characters', 'sounds', 'interiors', 'story', 'events'].map(read));
const { talk } = passengers.list.ferdi;

// Drives on like `now` and notes when something was said.
function ride(chatter, now, seconds) {
  const said = [];
  for (let time = 0; time < seconds; time += 0.05) {
    const line = chatter.update({ hit: false, step: 0, speed: 20, ...now }, talk, 0.05);
    if (line) said.push({ time, text: line.text });
  }
  return said;
}
const texts = (said) => [...new Set(said.map(({ text }) => text))];

test('he says what fits the distance to the wall', () => {
  assert.deepEqual(texts(ride(createChatter(), { step: 2 }, 20)), ['ferdiMore', 'ferdiShare']);
  assert.deepEqual(texts(ride(createChatter(), { step: 5 }, 20)), ['ferdiScrape']);
  assert.deepEqual(texts(ride(createChatter(), { step: 0 }, 40)), ['ferdiCloser', 'ferdiGrudge', 'ferdiFar']);
});

test('he has a word for the start and the finish, and some only for one event', () => {
  const drive = (now) => texts(ride(createChatter(), now, 20));
  assert.equal(drive({ event: 'square', driven: 5, left: 600 })[0], 'ferdiSlow');
  assert.equal(drive({ event: 'square', driven: 600, left: 50 })[0], 'ferdiAyran');
  const middle = { driven: 300, left: 300, step: 5 };
  assert.deepEqual(drive({ event: 'square', ...middle }), ['ferdiScrape']);
  assert.deepEqual(drive({ event: 'oldStreets', ...middle }).sort(), ['ferdiBurning', 'ferdiScrape', 'ferdiScratch']);
});

test('he keeps quiet while the car stands', () => {
  assert.deepEqual(ride(createChatter(), { speed: 0 }, 30), []);
});

test('he leaves pauses between his lines', () => {
  const said = ride(createChatter(), { step: 5 }, 60);
  assert.ok(said.length > 3);
  for (let i = 1; i < said.length; i++) assert.ok(said[i].time - said[i - 1].time >= talk.rest);
});

test('a crash cuts in at once, but not twice in a row', () => {
  const chatter = createChatter();
  assert.equal(ride(chatter, { step: 5 }, 0.6).length, 1);
  assert.deepEqual(texts(ride(chatter, { hit: true }, 0.05)), ['ferdiWrap']);
  assert.deepEqual(ride(chatter, { hit: true }, 1), []);
});

// A drift of `seconds` with Nazim beside the driver, then a second without one.
function drift(chatter, seconds, now = {}) {
  const said = [];
  for (let time = 0; time < seconds + 1; time += 0.05) {
    const line = chatter.update({ hit: false, step: 0, speed: 20, chain: time < seconds ? time : 0, driven: 300, left: 300, event: 'driveSon', ...now }, passengers.list.nazim.talk, 0.05);
    if (line) said.push({ time, text: line.text });
  }
  return said;
}
const parts = Object.values(passengers.list.nazim.talk.rules.story.parts);

test('his father tells the whole story in one long drift, each part on time', () => {
  const said = drift(createChatter(), 30).slice(0, parts.length);
  assert.deepEqual(said.map(({ text }) => text), parts.map(({ text }) => text));
  said.forEach(({ time }, i) => assert.ok(Math.abs(time - parts[i].at) < 0.15, `${time} for ${parts[i].at}`));
  assert.ok(events.list.driveSon.goals.at(-1) >= parts.at(-1).at, 'three stars are for whoever heard it all');
});

test('a break loses the thread, and the story goes on where it stopped', () => {
  const chatter = createChatter();
  assert.deepEqual(texts(drift(chatter, 2)), [], 'nothing to lose before the story began');
  assert.deepEqual(texts(drift(chatter, 9)), ['nazimYears', 'nazimMet', 'nazimWhere']);
  assert.deepEqual(texts(drift(chatter, 5)), ['nazimLeak', 'nazimWhen']);
  chatter.begin();
  assert.equal(texts(drift(chatter, 5))[0], 'nazimYears', 'a new try starts over');
});

test('everything a passenger needs exists', () => {
  for (const [name, { person = name, name: title, voice, pose, pause, holds, talk: { rules } }] of Object.entries(passengers.list)) {
    const spoken = Object.values(rules).flatMap(({ parts: told, ...rule }) => (told ? Object.values(told).map((part) => ({ ...rule, ...part })) : [rule]));
    assert.ok(characters.cast[person] && sounds.voice[voice], name);
    assert.ok(existsSync(new URL(`../src/assets/characters/${person}.glb`, import.meta.url)), name);
    if (holds) {
      assert.ok(characters.props[holds.model], holds.model);
      assert.ok(existsSync(new URL(`../src/assets/sets/${holds.model}.glb`, import.meta.url)), holds.model);
    }
    for (const used of [pose, pause?.pose, ...spoken.map((rule) => rule.pose)]) if (used) assert.ok(characters.poses[used], used);
    for (const { face } of spoken) assert.ok(characters.expressions[face], face);
    for (const { during = {} } of Object.values(rules)) for (const event of Object.keys(during)) assert.equal(events.list[event]?.passenger, name, event);
    for (const key of [title, ...spoken.flatMap((rule) => [...(rule.texts ?? [rule.text]), ...Object.values(rule.during ?? {}).flat()])]) assert.ok(en[key] && tr[key], key);
  }
  assert.deepEqual(Object.keys(passengers.vehicles).sort(), Object.keys(interiors).sort());
  for (const vehicle of Object.keys(passengers.backward.vehicles)) assert.ok(interiors[vehicle], vehicle);
  assert.ok(story.colors.wrapPaper);
});
