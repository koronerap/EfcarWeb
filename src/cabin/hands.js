// The hands of the driver, art/hands.blend. A hand holds the steering wheel, a
// knob or a handle, and changes from one to the other with open fingers.
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { data } from '../data/index.js';
import { clamp, radians } from '../game/math.js';
import { loadModel } from '../models.js';
import { createGrips } from './grip.js';

const smooth = (amount) => amount * amount * (3 - 2 * amount);
const UP = new THREE.Vector3(0, 1, 0);

function bonesOf(rig) {
  const bones = {};
  rig.traverse((object) => object.isBone && (bones[object.name] = object));
  return bones;
}

function createHand(rig, side, grips) {
  const root = new THREE.Group();
  root.scale.x = side; // The right hand is a left one in the mirror.
  root.add(rig);
  rig.traverse((object) => (object.frustumCulled = false));
  const bones = bonesOf(rig);
  const known = {};
  const rest = bones.forearm.quaternion.clone();

  const palmTo = new THREE.Vector3();
  const fingersTo = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const turned = new THREE.Quaternion();
  const goal = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fingers: grips.open };
  const start = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fingers: grips.open };
  const now = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fingers: Object.fromEntries(Object.entries(grips.open).map(([name, turn]) => [name, turn.clone()])) };

  // `hold` says what is held: `at` its middle, `along` the way the thumb points,
  // or for a knob `along` the way out of it. The hand turns around it until it
  // goes on in the direction of the lower arm, which comes from `elbow`. A flat palm
  // presses against `along`, with fingers that point `upright` more than the arm does.
  // With `open` it is ready to take hold, but does not.
  function aim({ kind, at, along, radius, bend, wrist, up, upright, open }, elbow) {
    const grip = (known[`${kind} ${radius} ${bend}`] ??= grips[kind](radius, bend));
    axis.copy(along).normalize();
    fingersTo.subVectors(at, elbow);
    fingersTo.addScaledVector(axis, -fingersTo.dot(axis)).normalize();
    if (kind === 'knob') {
      palmTo.copy(axis).negate();
      // Over the top of the knob and a little down on the far side.
      x.crossVectors(palmTo, fingersTo);
      turned.setFromAxisAngle(x, radians(wrist));
      palmTo.applyQuaternion(turned);
      fingersTo.applyQuaternion(turned);
    } else if (kind === 'palm') {
      fingersTo.addScaledVector(up, upright).normalize();
      palmTo.copy(axis).negate();
      // The heel of the hand presses hardest.
      turned.setFromAxisAngle(x.crossVectors(fingersTo, axis).normalize(), radians(wrist));
      palmTo.applyQuaternion(turned);
      fingersTo.applyQuaternion(turned);
    } else {
      fingersTo.applyAxisAngle(axis, side * radians(wrist));
      palmTo.crossVectors(fingersTo, axis).multiplyScalar(side);
    }
    x.copy(palmTo).multiplyScalar(-side);
    y.copy(fingersTo).negate();
    goal.quaternion.setFromRotationMatrix(matrix.makeBasis(x, y, axis.crossVectors(x, y)));
    goal.position.copy(at).addScaledVector(palmTo, grip.middle.x).addScaledVector(fingersTo, grip.middle.y);
    axis.set(0, 0, 1).applyQuaternion(goal.quaternion);
    goal.position.addScaledVector(axis, -grip.middle.z);
    goal.fingers = open ? grips.open : grip.fingers;
  }

  return {
    root,
    wrist: now.position,
    // `arrived` goes from 0 at the last thing it held to 1 at this one. On the way it
    // rises a little, or goes around by `clear`.
    hold(what, elbow, arrived, clear) {
      const { arc, opening } = data.cockpit.tools;
      aim(what, elbow);
      const way = smooth(clamp(arrived, 0, 1));
      const between = Math.sin(way * Math.PI);
      now.position.lerpVectors(start.position, goal.position, way);
      if (clear) now.position.addScaledVector(clear, between);
      else now.position.y += between * arc;
      now.quaternion.slerpQuaternions(start.quaternion, goal.quaternion, way);
      for (const [name, turn] of Object.entries(now.fingers)) {
        turn.slerpQuaternions(start.fingers[name], goal.fingers[name], way).slerp(grips.open[name], between * opening);
        bones[name].quaternion.copy(turn);
      }
      root.position.copy(now.position);
      root.quaternion.copy(now.quaternion);
      // The lower arm leaves toward the elbow.
      x.subVectors(elbow, now.position).applyQuaternion(turned.copy(now.quaternion).invert()).normalize();
      x.x *= side;
      bones.forearm.quaternion.setFromUnitVectors(UP, x).multiply(rest);
    },
    // Remembers where it is, on leaving for something else.
    leave() {
      start.position.copy(now.position);
      start.quaternion.copy(now.quaternion);
      start.fingers = Object.fromEntries(Object.entries(now.fingers).map(([name, turn]) => [name, turn.clone()]));
    },
  };
}

export async function loadHands() {
  const { model, paint } = await loadModel('hands');
  // Measured before either hand is moved or mirrored.
  const grips = createGrips(model.getObjectByProperty('type', 'Bone').parent, bonesOf(model));
  const other = clone(model);
  const left = createHand(model, 1, grips);
  const right = createHand(other, -1, grips);
  return { left, right, paint };
}
