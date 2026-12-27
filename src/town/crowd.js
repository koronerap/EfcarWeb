// The people of the streets, drawn: the ones who walk by and the groups that talk or sit.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { boneUniforms } from './materials.js';
import { createMovers } from './movers.js';
import { ROW, writeBones } from './people.js';
import { PERSON } from './stuffs.js';
import { createWalkers, findStrips, planWays } from './walkers.js';

const PAVEMENT_Y = 0.12;
const PATIENCE = 6; // Milliseconds of work before the game draws its next frame.

// `people` is the cast by name, as loadPerson gives it. `things` stand on the pavement.
export async function createCrowd(people, town, things, materials, pause) {
  const { at, walkers: tuning, tinted, simple } = data.street.people;
  const { groups } = data.street.people;
  const cast = Object.keys(people);
  const height = (x, z) => town.terrain.height(x, z);

  const everybody = Object.entries(at).flatMap(([name, texts]) =>
    texts.map((text, i) => {
      const [place, tint] = text.split(' #');
      const [x, y, z, degrees] = place.split(' ').map(Number);
      const { who } = groups[name];
      const matrix = new THREE.Matrix4().makeRotationY((degrees * Math.PI) / 180).setPosition(x, y + height(x, z), z);
      return { who, x, z, matrix, move: people[who].moves[name], since: i * 3.7, color: new THREE.Color(tint ? `#${tint}` : people[who].tint) };
    }),
  );
  const standing = everybody.map(({ x, z }) => ({ x, z, radius: 0.3 }));
  const strips = findStrips(town, tuning);
  await pause();
  const ways = [];
  let since = performance.now();
  for (const way of planWays(strips, [...things, ...standing], tuning)) {
    ways.push(way);
    if (performance.now() - since < PATIENCE) continue;
    await pause();
    since = performance.now();
  }
  const walkers = createWalkers(ways, tuning);
  await pause();
  walkers.people.forEach((walker, i) => {
    const who = cast[i % cast.length];
    everybody.push({ who, walker, matrix: new THREE.Matrix4(), move: people[who].moves.walk, color: new THREE.Color(tuning.jackets[i % tuning.jackets.length]) });
  });

  const most = Math.max(...cast.map((who) => people[who].bones));
  const rows = Math.min(everybody.length, tuning.mostSeen);
  const bones = new THREE.DataTexture(new Float32Array(most * ROW * rows), most * 3, rows, THREE.RGBAFormat, THREE.FloatType);
  boneUniforms.bones.value = bones;
  const paint = { colors: {}, glow: {}, tinted: [tinted], stuff: PERSON };
  const kinds = Object.fromEntries(cast.map((who) => [who, { parts: people[who].parts, paint, errors: simple, most: Math.min(rows, everybody.filter((person) => person.who === who).length) }]));
  const movers = createMovers(kinds, data.map.simple, materials.people, materials.peopleShadow);
  let time = 0;
  return {
    group: movers.group,
    within: movers.within,
    walkers,
    update(car, camera, pixels, range, dt) {
      time += dt;
      const reach = Math.min(range, data.street.view);
      const away = ({ x, z }) => Math.hypot(x - car.x, z - car.z);
      walkers.update(dt, (walker) => away(walker) < reach + 20);
      const places = Object.fromEntries(cast.map((who) => [who, []]));
      let seen = everybody.map((person) => ({ person, metres: away(person.walker ?? person) })).filter(({ metres }) => metres < reach);
      if (seen.length > rows) seen = seen.sort((a, b) => a.metres - b.metres).slice(0, rows);
      for (const [seed, { person }] of seen.entries()) {
        const { who, walker, move, matrix } = person;
        const { x, z } = walker ?? person;
        person.seed = seed; // Tells the shader the row of the bones.
        if (walker) matrix.makeRotationY(walker.heading).setPosition(x, PAVEMENT_Y + height(x, z), z);
        writeBones(move, people[who].bones, walker ? walker.metres / move.metres : (time + person.since) / move.seconds, bones.image.data, seed * most * ROW);
        places[who].push(person);
      }
      bones.needsUpdate = true;
      movers.show(places, camera, pixels);
    },
    dispose() {
      movers.dispose();
      bones.dispose();
    },
  };
}
