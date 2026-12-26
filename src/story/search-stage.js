// The people and things that stand in the town while the player searches it. Who they
// are and where they stand is in missions.json, measured from a place of story.json.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ground } from '../game/footing.js';
import { radians } from '../game/math.js';
import { createCharacter } from './character.js';
import { loadPlace, streetHeight } from './place.js';

export function createSearchStage(scene, secondsOf) {
  const known = {}; // Everybody by the name of their place, as promises.
  const here = {}; // The same once they arrived.
  const target = new THREE.Vector3();

  const tuning = (name) => data.missions.search.places[name];
  const placeOf = (name) => data.story.places[tuning(name).place];
  const spotOf = (name) => {
    const [x, z, degrees] = placeOf(name).spot.split(' ').map(Number);
    return { x, z, heading: radians(degrees) };
  };

  async function load(name) {
    const { who, prop } = tuning(name);
    const [person, thing] = await Promise.all([createCharacter(who), prop && loadPlace(prop)]);
    const group = new THREE.Group();
    group.visible = false;
    group.add(person.root);
    if (thing) group.add(thing);
    scene.add(group);
    here[name] = { group, person, thing, line: undefined };
  }

  function arrange({ group, person, thing }, name) {
    const place = placeOf(name);
    const { at, lift = 0, propAt, pose, leftHand, rightHand } = tuning(name);
    const { x, z, heading } = spotOf(name);
    group.position.set(x, ground.height(x, z) + (place.raised ?? 0), z);
    group.rotation.y = heading;
    group.updateWorldMatrix(true, false);
    const [left, ahead, degrees] = at;
    person.root.position.set(left, streetHeight(group, place, left, ahead) + lift, ahead);
    person.root.rotation.y = radians(degrees);
    person.setPose(pose);
    if (thing) {
      const [px, py, pz, turn] = propAt;
      thing.position.set(px, streetHeight(group, place, px, pz) + py, pz);
      thing.rotation.y = radians(turn);
    }
    group.updateWorldMatrix(true, true);
    for (const [side, hand] of [['left', leftHand], ['right', rightHand]]) {
      person.reach(side, hand ? person.root.localToWorld(target.set(...data.story.held[hand])) : null);
    }
  }

  return {
    // Resolves to whether somebody new arrived, who has to be drawn once.
    async prepare(names) {
      const missing = names.filter((name) => !here[name]);
      await Promise.all(missing.map((name) => (known[name] ??= load(name).catch((error) => {
        delete known[name]; // The next drive tries it again.
        throw error;
      }))));
      return missing.length > 0;
    },
    // Where the person of a place stands, as { x, z }.
    spot(name) {
      const { x, z, heading } = spotOf(name);
      const [left, ahead] = tuning(name).at;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      return { x: x + left * cos + ahead * sin, z: z - left * sin + ahead * cos };
    },
    hide() {
      for (const { group } of Object.values(here)) group.visible = false;
    },
    // `open` are the places still to be found. Whoever was found stays until the car is
    // far away. `talk` is the running talk as { name, line }.
    update(car, open, talk, dt) {
      const { seenWithin, looksWithin } = data.missions.search;
      for (const [name, one] of Object.entries(here)) {
        const { group, person } = one;
        const { x, z } = this.spot(name);
        const away = Math.hypot(x - car.x, z - car.z);
        const before = group.visible;
        group.visible = away < seenWithin && (before || open.includes(name));
        if (!group.visible) continue;
        arrange(one, name);
        person.setExpression(tuning(name).expression);
        person.lookAt(away < looksWithin ? target.set(car.x, ground.height(car.x, car.z) + 1.1, car.z).clone() : null);
        const line = talk?.name === name ? talk.line : undefined;
        if (line !== one.line) {
          one.line = line;
          person.setTalking(false);
          one.left = line?.startsWith(`${tuning(name).who} `) ? secondsOf(line) - data.passengers.lines.staysSeconds : 0;
          if (one.left > 0) person.setTalking(true);
        } else if (one.left > 0 && (one.left -= dt) <= 0) person.setTalking(false);
        if (!before) person.settle();
        person.update(dt);
      }
    },
  };
}
