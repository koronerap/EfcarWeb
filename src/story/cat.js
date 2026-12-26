// Moves the cat of the story. The model has three poses with the same head, and an open
// and a shut version of every eye. How it moves is in story.json.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { clamp, ease, radians } from '../game/math.js';

const POSES = ['sleep', 'sit', 'hang'];
const UP = new THREE.Vector3(0, 1, 0);

export function createCat(model) {
  const parts = Object.fromEntries(POSES.map((pose) => {
    const node = (name) => model.getObjectByName(`${pose}${name}`);
    const head = node('Head');
    const eyes = ['Left', 'Right'].map((side) => ({ open: node(`HeadEyeOpen${side}`), shut: node(`HeadEyeShut${side}`) }));
    return [pose, { root: model.getObjectByName(pose), body: node('Body'), head, rest: head.quaternion.clone(), tail: node('Tail'), eyes }];
  }));
  const target = new THREE.Vector3();
  const turned = new THREE.Quaternion();
  let time = 0;
  let turn = 0;

  return {
    // `wakes` are the seconds between which one eye is open in this shot, `look` a point in the world.
    show({ pose = 'sleep', wakes }, shotTime, look, dt) {
      const { breathSeconds, breath, blinkEvery, blinkSeconds, tailDegrees, tailSeconds, maxTurn, turnRate } = data.story.cat;
      time += dt;
      for (const name of POSES) parts[name].root.visible = name === pose;
      const { root, body, head, rest, tail, eyes } = parts[pose];
      const asleep = pose === 'sleep';
      const peeks = Boolean(wakes) && shotTime >= wakes[0] && shotTime < wakes[1];
      const blinks = time % blinkEvery < blinkSeconds;
      eyes.forEach(({ open, shut }, side) => {
        open.visible = asleep ? peeks && side === 0 : !blinks;
        shut.visible = !open.visible;
      });
      body.scale.y = asleep ? 1 + breath * Math.sin((time / breathSeconds) * Math.PI * 2) : 1;
      tail.rotation.y = asleep ? 0 : radians(tailDegrees) * Math.sin((time / tailSeconds) * Math.PI * 2);
      let wanted = 0;
      if (look && !asleep) {
        root.worldToLocal(target.copy(look)).sub(head.position);
        wanted = clamp(Math.atan2(target.x, target.z), -radians(maxTurn), radians(maxTurn));
      }
      turn = ease(turn, wanted, turnRate, dt);
      head.quaternion.copy(turned.setFromAxisAngle(UP, turn)).multiply(rest);
    },
  };
}
