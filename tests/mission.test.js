import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { callerIn, chapterOfScene, conversation, createMission, hiddenEvents, openingOf, plan } from '../src/story/mission.js';
import { findCrossings, findStops } from '../src/town/crossings.js';
import { createTown } from '../src/town/roads.js';
import { planStops, stopOf } from '../src/town/signals.js';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [missions, story, events, map, sounds, passengers, characters] = await Promise.all(['missions', 'story', 'events', 'map', 'sounds', 'passengers', 'characters'].map(read));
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
  assert.deepEqual(next({ done: Object.keys(chapters), read: Object.values(chapters).flatMap(({ after = [] }) => after) }), [undefined, false, undefined, undefined, undefined, []]);
});

test('the third chapter meets at the light, needs one star and then ends', () => {
  const { goal, meeting, event, ending, messages: texts } = chapters.third;
  const scene = openingOf(chapters, 'third');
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
  assert.ok(hiddenEvents(save(before), missions).includes(event));
  assert.ok(!hiddenEvents(save(met), missions).includes(event));
});

test('the fourth chapter goes from the shop to its event and then to the hospital', () => {
  const { meeting, event, ending } = chapters.fourth;
  const scene = openingOf(chapters, 'fourth');
  const met = { done: ['first', 'second', 'third'], seen: [scene, meeting] };
  assert.deepEqual([plan(save(met), missions).event, plan(save(met), missions).ending], [event, undefined]);
  assert.equal(plan(save({ ...met, events: { [event]: { best: 9, reached: 1 } } }), missions).ending, ending);
  assert.ok(hiddenEvents(save({ ...met, seen: [scene] }), missions).includes(event));
  assert.equal(events.list[event].passenger, 'ferdi');
});

test('the fifth chapter goes from the office to its event, and dad writes afterwards', () => {
  const { meeting, event, ending, messages: texts, after } = chapters.fifth;
  const scene = openingOf(chapters, 'fifth');
  const before = { done: ['first', 'second', 'third', 'fourth'], read: ['messageGift'] };
  assert.deepEqual([plan(save(before), missions).call, plan(save(before), missions).caller], [true, 'callerBoss']);
  assert.ok(hiddenEvents(save({ ...before, seen: [scene] }), missions).includes(event));
  const met = { ...before, seen: [scene, meeting] };
  assert.equal(plan(save(met), missions).event, event);
  assert.equal(events.list[event].caller, 'klod');
  assert.equal(plan(save({ ...met, events: { [event]: { best: 9, reached: 1 } } }), missions).ending, ending);
  assert.deepEqual(plan(save({ ...met, done: [...before.done, 'fifth'] }), missions).messages, after);
  assert.equal(conversation(texts, missions).caller, 'callerBoss');
  assert.deepEqual(conversation(['messageGift', ...texts, ...after], missions), { caller: 'callerDad', read: ['messageGift', ...after] });
});

test('the sixth chapter goes from the pavement to its event with the load and ends at the house of the father', () => {
  const { meeting, event, ending, exit, after } = chapters.sixth;
  const scene = openingOf(chapters, 'sixth');
  const before = { done: ['first', 'second', 'third', 'fourth', 'fifth'], read: ['messageGift', 'messageOilOnMe'] };
  assert.deepEqual([plan(save(before), missions).call, plan(save(before), missions).caller], [true, 'callerLandlord']);
  assert.ok(hiddenEvents(save({ ...before, seen: [scene] }), missions).includes(event));
  const met = { ...before, seen: [scene, meeting] };
  assert.equal(plan(save(met), missions).event, event);
  assert.equal(events.list[event].load, true);
  assert.equal(plan(save({ ...met, events: { [event]: { best: 9, reached: 1 } } }), missions).ending, ending);
  assert.equal(story.scenes[ending].goal, exit);
  assert.deepEqual(conversation(after, missions), { caller: 'callerLandlord', read: after });
});

test('the seventh chapter goes from the garage up the hill, and two people write afterwards', () => {
  const { meeting, event, ending, exit, after } = chapters.seventh;
  const scene = openingOf(chapters, 'seventh');
  const done = Object.keys(chapters).slice(0, 6);
  const before = { done, read: done.flatMap((name) => chapters[name].after ?? []) };
  assert.deepEqual([plan(save(before), missions).call, plan(save(before), missions).caller], [true, 'callerDad']);
  assert.ok(hiddenEvents(save({ ...before, seen: [scene] }), missions).includes(event));
  const met = { ...before, seen: [scene, meeting] };
  assert.equal(plan(save(met), missions).event, event);
  assert.deepEqual([events.list[event].passenger, events.list[event].type], ['nazim', 'chain']);
  assert.equal(plan(save({ ...met, events: { [event]: { best: 9, reached: 1 } } }), missions).ending, ending);
  assert.equal(story.scenes[ending].goal, exit);
  assert.deepEqual(plan(save({ ...met, done: [...done, 'seventh'] }), missions).messages, after);
  assert.deepEqual(conversation(after.slice(0, 1), missions), { caller: 'callerMum', read: after.slice(0, 1) });
  // The landlord goes on below what he wrote a chapter ago.
  assert.deepEqual(conversation([...chapters.sixth.after, ...after], missions), { caller: 'callerLandlord', read: [...chapters.sixth.after, after[1]] });
});

test('the ninth chapter drives to the shop and on to the hospital, both against the clock', () => {
  const { meeting, then, ending, after, goal, time } = chapters.ninth;
  const scene = openingOf(chapters, 'ninth');
  const done = Object.keys(chapters).slice(0, 8);
  const before = { done, read: done.flatMap((name) => chapters[name].after ?? []) };
  const wants = (part) => {
    const { call: rings, goal: to, time: within, passenger, ending: last } = plan(save({ ...before, ...part }), missions);
    return [rings, to, within, passenger, last];
  };
  assert.deepEqual(wants({}), [true, undefined, undefined, undefined, undefined]);
  assert.deepEqual(wants({ seen: [scene] }), [false, goal, time, undefined, undefined]);
  assert.deepEqual(wants({ seen: [scene, meeting] }), [false, then.goal, then.time, then.passenger, undefined]);
  assert.ok(story.scenes[ending] && passengers.list[then.passenger] && missions.goals[then.goal]);
  for (const extra of then.wears) assert.ok(characters.cast[passengers.list[then.passenger].person].extras.includes(extra), extra);
  assert.deepEqual(conversation([...before.read, after[0]], missions).caller, 'nameRifat');
  assert.equal(conversation([...before.read, ...after], missions).caller, 'callerDad');
});

test('the phone does not ring before the car is far enough away', () => {
  const mission = createMission({ call: true, messages: ['a'] }, missions);
  const came = [];
  for (let time = 0; time < 200; time += 0.1) {
    const { tone, message } = mission.update(0.1, false);
    if (tone || message) came.push(message ?? 'tone');
  }
  assert.deepEqual(came, ['a']);
  assert.ok(mission.update(0.1, true).tone);
});

test('a chapter without an event goes from its meeting to its ending', () => {
  const chapter = { scene: 'call', goal: 'place', meeting: 'meet', ending: 'end', messages: [] };
  const next = plan(save({ seen: ['call', 'meet'] }), { chapters: { only: chapter } });
  assert.deepEqual([next.goal, next.event, next.ending], [undefined, undefined, 'end']);
  assert.deepEqual(hiddenEvents(save({}), { chapters: { only: chapter } }), []);
});

test('the phone shows only what the last writer wrote', () => {
  const [dad, ferdi] = [chapters.second.messages, chapters.fourth.messages];
  assert.deepEqual(conversation([...dad, ferdi[0]], missions), { caller: 'callerFerdi', read: [ferdi[0]] });
  assert.deepEqual(conversation(dad, missions), { caller: 'callerDad', read: dad });
  assert.deepEqual(conversation([], missions).read, []);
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

test('an answered call says every line in turn and then ends', () => {
  const talk = [...chapters.fourth.talk, 'wait 3', 'efe storyDad'];
  const mission = createMission({ call: true, talk, messages: [] }, missions, () => 2);
  for (let time = 0; !mission.ringing; time += 0.1) assert.ok(time < call.firstAfter + 1 && mission.update(0.1));
  assert.ok(mission.busy);
  mission.answer();
  assert.equal(mission.ringing, false);
  const said = [];
  for (let time = 0; mission.busy; time += 0.1) {
    assert.ok(time < 30);
    const { line, ended, tone } = mission.update(0.1);
    assert.ok(!tone);
    if (line) said.push({ time, line });
    if (ended) said.push({ time, line: 'ended' });
  }
  assert.deepEqual(said.map(({ line }) => line), [...chapters.fourth.talk, 'efe storyDad', 'ended']);
  assert.ok(said.at(-2).time - said.at(-3).time > 5, 'the silence');
  assert.ok(said.slice(1).every(({ time }, i) => time - said[i].time > 2));
  assert.equal(mission.talked, undefined);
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
    assert.ok(story.scenes[chapter.scene] || (chapter.talk?.length && chapter.goal), name);
    for (const line of chapter.talk ?? []) {
      const [who, text, title = `name${who[0].toUpperCase()}${who.slice(1)}`] = line.split(' ');
      assert.ok(who === 'wait' ? Number(text) > 0 : sounds.voice[who] && en[title] && tr[title] && en[text] && tr[text], line);
    }
    assert.ok(chapter.event ? events.list[chapter.event] : missions.goals[chapter.goal] && story.scenes[chapter.ending], name);
    if (chapter.meeting) assert.ok(story.scenes[chapter.meeting] && missions.goals[chapter.goal], name);
    for (const goal of [chapter.goal, chapter.then?.goal].filter(Boolean)) {
      const text = `goal${goal[0].toUpperCase()}${goal.slice(1)}`;
      for (const key of [text, `${text}Line`]) assert.ok(en[key] && tr[key], key);
    }
    if (chapter.exit) assert.ok(missions.goals[chapter.exit].exit, name);
    assert.ok(en[callerIn(chapter)] && tr[callerIn(chapter)], name);
    for (const scene of [chapter.scene, chapter.meeting, chapter.ending]) if (scene) assert.equal(chapterOfScene(chapters, scene), name);
    for (const text of [...(chapter.messages ?? []), ...(chapter.after ?? [])]) assert.ok(en[text] && tr[text], text);
    for (const [text, writer] of Object.entries(chapter.writers ?? {})) assert.ok([...(chapter.messages ?? []), ...chapter.after].includes(text) && en[writer] && tr[writer], text);
  }
  assert.ok(!missions.coming || !chapters[missions.coming] && en[`chapter${missions.coming[0].toUpperCase()}${missions.coming.slice(1)}`]);
});
