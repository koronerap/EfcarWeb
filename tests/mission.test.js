import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chapterOfScene, createMission, hiddenEvents, plan } from '../src/story/mission.js';
import { findCrossings, findStops } from '../src/town/crossings.js';
import { createTown } from '../src/town/roads.js';
import { planStops, stopOf } from '../src/town/signals.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [missions, story, events, map] = await Promise.all(['missions', 'story', 'events', 'map'].map(read));
const { call, messages, chapters } = missions;
const save = (part) => ({ done: [], seen: [], read: [], ...part });

// Drives for a while and notes when something happened.
function wait(mission, seconds) {
  const happened = [];
  for (let time = 0; time < seconds; time += 0.1) {
    const { tone, message } = mission.update(0.1);
    if (tone || message) happened.push({ time, what: message ?? 'tone' });
  }
  return happened;
}

test('the story goes from the event to the call, the way and the gift', () => {
  const next = (part) => {
    const { chapter, call: rings, goal, event, ending, messages: texts } = plan(save(part), missions);
    return [chapter, rings, goal, event, ending, texts];
  };
  assert.deepEqual(next(), ['first', false, undefined, 'seafront', undefined, []]);
  assert.deepEqual(next({ done: ['first'], seen: ['first'] }), ['second', true, undefined, undefined, undefined, []]);
  assert.deepEqual(next({ done: ['first'], seen: ['first', 'second'], read: ['messageOil'] }), ['second', false, 'hospital', undefined, undefined, ['messageCheap', 'messageAnswer']]);
  assert.deepEqual(next({ done: Object.keys(chapters), read: ['messageGift'] }), [undefined, false, undefined, undefined, undefined, []]);
});

test('the third chapter meets at the light, needs one star and then ends', () => {
  const { scene, goal, meeting, event, ending, messages: texts } = chapters.third;
  const before = { done: ['first', 'second'], read: ['messageGift'] };
  assert.equal(plan(save(before), missions).call, true);
  const onTheWay = plan(save({ ...before, seen: [scene] }), missions);
  assert.deepEqual([onTheWay.goal, onTheWay.event, onTheWay.messages], [goal, undefined, texts]);
  const met = { ...before, seen: [scene, meeting] };
  for (const tries of [{}, { [event]: { best: 1, reached: 0 } }]) {
    const next = plan(save({ ...met, events: tries }), missions);
    assert.deepEqual([next.goal, next.event, next.ending, next.messages], [undefined, event, undefined, []]);
  }
  const won = plan(save({ ...met, events: { [event]: { best: 9, reached: 1 } } }), missions);
  assert.deepEqual([won.event, won.ending], [undefined, ending]);
  assert.deepEqual(hiddenEvents(save(before), missions), [event]);
  assert.deepEqual(hiddenEvents(save(met), missions), []);
});

test('the red light of the story is the one at its stop line', () => {
  const { at, near, redWithin } = missions.goals.redLight;
  const [x, z, degrees] = at.split(' ').map(Number);
  const heading = (degrees * Math.PI) / 180 + Math.PI; // The way the light looks.
  const stop = stopOf({ x, z, heading }, planStops(findStops(findCrossings(createTown(map), map))));
  assert.equal(stop?.road, 'avenue');
  const ahead = (stop.x - x) * Math.sin(stop.heading) + (stop.z - z) * Math.cos(stop.heading);
  assert.ok(ahead > 2.2 && ahead < 4, `${ahead.toFixed(2)} m before the line`);
  assert.ok(redWithin > near * 3);
});

test('the phone rings again until somebody answers', () => {
  const mission = createMission({ call: true, messages: [] }, missions);
  const tones = wait(mission, call.firstAfter + (call.ringSeconds + call.again) * 2).map(({ time }) => time);
  assert.ok(Math.abs(tones[0] - call.firstAfter) < 0.3);
  assert.ok(tones.some((time) => time > call.firstAfter + call.ringSeconds + call.again - 0.5), 'rings a second time');
  const pauses = tones.slice(1).map((time, i) => time - tones[i]);
  assert.ok(Math.min(...pauses) > call.ringEvery - 0.3 && Math.max(...pauses) > call.again - 0.3);
});

test('a chapter can send its messages faster', () => {
  const { messages: texts, pace } = chapters.third;
  const came = wait(createMission({ call: false, messages: texts, pace }, missions), pace.firstAfter + pace.every * texts.length);
  assert.deepEqual(came.map(({ what }) => what), texts);
});

test('every message comes once, with time in between', () => {
  const texts = ['a', 'b', 'c'];
  const mission = createMission({ call: false, messages: texts }, missions);
  const came = wait(mission, messages.firstAfter + messages.every * 5);
  assert.deepEqual(came.map(({ what }) => what), texts);
  assert.ok(came.slice(1).every(({ time }, i) => time - came[i].time > messages.every - 0.3));
  assert.equal(mission.ringing, false);
});

test('every chapter refers to things that exist', () => {
  for (const [name, chapter] of Object.entries(chapters)) {
    assert.ok(story.scenes[chapter.scene], name);
    assert.ok(chapter.event ? events.list[chapter.event] : missions.goals[chapter.goal] && story.scenes[chapter.ending], name);
    if (chapter.meeting) assert.ok(story.scenes[chapter.meeting] && events.list[chapter.event] && chapter.goal, name);
    for (const scene of [chapter.scene, chapter.meeting, chapter.ending]) if (scene) assert.equal(chapterOfScene(chapters, scene), name);
    for (const text of [...(chapter.messages ?? []), ...(chapter.after ?? [])]) assert.ok(en[text] && tr[text], text);
  }
  assert.ok(!chapters[missions.coming] && en[`chapter${missions.coming[0].toUpperCase()}${missions.coming.slice(1)}`]);
});
