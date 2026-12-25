import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chapterOfScene, createMission, plan } from '../src/story/mission.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [missions, story, events] = await Promise.all(['missions', 'story', 'events'].map(read));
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
  assert.deepEqual(plan(save(), missions), { chapter: 'first', call: false, goal: undefined, messages: [] });
  assert.deepEqual(plan(save({ done: ['first'], seen: ['first'] }), missions), { chapter: 'second', call: true, goal: undefined, messages: [] });
  const answered = plan(save({ done: ['first'], seen: ['first', 'second'], read: ['messageOil'] }), missions);
  assert.deepEqual([answered.call, answered.goal, answered.messages], [false, 'hospital', ['messageCheap', 'messageAnswer']]);
  assert.deepEqual(plan(save({ done: ['first', 'second'] }), missions), { chapter: undefined, call: false, goal: undefined, messages: ['messageGift'] });
});

test('the phone rings again until somebody answers', () => {
  const mission = createMission({ call: true, messages: [] }, missions);
  const tones = wait(mission, call.firstAfter + (call.ringSeconds + call.again) * 2).map(({ time }) => time);
  assert.ok(Math.abs(tones[0] - call.firstAfter) < 0.3);
  assert.ok(tones.some((time) => time > call.firstAfter + call.ringSeconds + call.again - 0.5), 'rings a second time');
  const pauses = tones.slice(1).map((time, i) => time - tones[i]);
  assert.ok(Math.min(...pauses) > call.ringEvery - 0.3 && Math.max(...pauses) > call.again - 0.3);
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
    assert.equal(chapterOfScene(chapters, chapter.scene), name);
    for (const text of [...(chapter.messages ?? []), ...(chapter.after ?? [])]) assert.ok(en[text] && tr[text], text);
  }
  assert.ok(!chapters[missions.coming] && en[`chapter${missions.coming[0].toUpperCase()}${missions.coming.slice(1)}`]);
});
