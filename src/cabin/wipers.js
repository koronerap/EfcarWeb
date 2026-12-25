// The wipers of the car in the story. Every blade turns around its own upward
// axis, which stands square on the glass. Those of the cockpits are in glass.js.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { radians } from '../game/math.js';

const UP = new THREE.Vector3(0, 1, 0);

// `wiped` counts seconds, one way and back takes data.story.wipers.seconds.
export const wiperTurn = (wiped) => 0.5 - 0.5 * Math.cos((wiped / data.story.wipers.seconds) * Math.PI * 2);

export function createWipers(place) {
  const blades = ['wiperLeft', 'wiperRight'].map((name) => {
    const blade = place.getObjectByName(name);
    return { blade, rest: blade.quaternion.clone() };
  });
  const turned = new THREE.Quaternion();
  return {
    show(wiped) {
      turned.setFromAxisAngle(UP, radians(data.story.wipers.degrees) * wiperTurn(wiped));
      for (const { blade, rest } of blades) blade.quaternion.copy(rest).multiply(turned);
    },
  };
}
