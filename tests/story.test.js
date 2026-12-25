import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import en from '../src/locales/en.js';
import tr from '../src/locales/tr.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../src/data/${file}.json`, import.meta.url), 'utf8'));
const [story, characters, sounds] = await Promise.all(['story', 'characters', 'sounds'].map(read));

// A typing mistake in the data would otherwise only show up while watching.
test('every shot refers to things that exist', () => {
  for (const [name, { shots }] of Object.entries(story.scenes)) {
    let location;
    for (const [shotName, shot] of Object.entries(shots)) {
      const where = `${name}.${shotName}`;
      location = shot.location ?? location;
      // `ear` and the handles are parts of a character and of the stretcher.
      const places = { ...characters.cast, ...story.points[location], ...story.held.props, flowers: 1, phone: 1, page: 1, camera: 1, handleLeft: 1, handleRight: 1 };
      assert.ok(story.places[location] && (shot.location !== 'hospital' || shot.stretcher), where);
      assert.ok(shot.seconds > 0 && shot.camera, where);
      for (const [who, actor] of Object.entries(shot.actors ?? {})) {
        assert.ok(characters.cast[who], `${where} ${who}`);
        assert.ok(characters.poses[actor.pose], `${where} ${actor.pose}`);
        assert.ok(characters.expressions[actor.expression], `${where} ${actor.expression}`);
        assert.ok(!actor.look || places[actor.look], `${where} looks at ${actor.look}`);
        for (const hand of [actor.leftHand, actor.rightHand]) assert.ok(!hand || places[hand] || story.held[hand], `${where} reaches for ${hand}`);
      }
      if (shot.line) {
        assert.ok(en[shot.line.text] && tr[shot.line.text], `${where} ${shot.line.text}`);
        const person = characters.cast[shot.line.who].as ?? shot.line.who;
        assert.ok(sounds.voice[person], `${where} voice of ${shot.line.who}`);
        const name = shot.line.name ?? `name${person[0].toUpperCase()}${person.slice(1)}`;
        assert.ok(en[name] && tr[name], `${where} ${name}`);
        assert.ok(shot.line.after < shot.seconds, `${where} speaks too late`);
      }
      for (const [prop, place] of Object.entries(shot.props ?? {})) {
        const [who, side] = place.split(' ');
        assert.ok(story.held.props[prop] && (['', 'bonnet'].includes(place) || (characters.cast[who] && ['left', 'right'].includes(side))), `${where} ${prop} at ${place}`);
      }
      if (shot.cue) assert.ok(shot.cue.name in sounds.cues, `${where} ${shot.cue.name}`);
    }
  }
});

test('both languages have the same texts', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(tr).sort());
});
