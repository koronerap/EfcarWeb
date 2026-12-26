// A character of the story. The model, bones and mouth shapes are made in
// Blender (art/*.blend); colours, expressions and poses are in characters.json.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { clamp, ease, mix, radians } from '../game/math.js';
import { loadModel } from '../models.js';
import { addRim } from '../picture/rim.js';

const EYE_HEIGHT = 0.17; // Metres above the head joint.
const SMOOTH = { eyeWhite: 0.3, eyes: 0.3, pupil: 0.2, lips: 0.55, glasses: 0.35, hair: 0.6, skin: 0.72, sweat: 0.12 }; // Roughness, 0.85 for the rest.
const ELBOW = [0.55, -1, -0.35]; // Where the elbow of a reaching arm points: outward, up and forward.
const PALM = new THREE.Vector3(0, 0.062, 0); // In the hand.
const euler = new THREE.Euler();
const turned = (x, y, z, order) => new THREE.Quaternion().setFromEuler(euler.set(x, y, z, order));

// Poses describe limbs that hang straight down, while the model rests with its
// limbs spread. This turns a bone in the character's own axes from that rest.
function createJoint(bone, model) {
  const rest = bone.quaternion.clone();
  const parentTurn = new THREE.Quaternion();
  const modelTurn = model.getWorldQuaternion(new THREE.Quaternion()).invert();
  bone.parent.getWorldQuaternion(parentTurn).premultiply(modelTurn);
  const back = parentTurn.clone().invert();
  const start = bone.getWorldPosition(new THREE.Vector3());
  // The angle a limb is spread sideways in the resting model.
  const spread = () => {
    const child = bone.children.find((item) => item.isBone);
    const along = child.getWorldPosition(new THREE.Vector3()).sub(start);
    return Math.atan2(along.x, -along.y);
  };
  return {
    bone,
    start,
    spread,
    turn: (turn) => bone.quaternion.copy(back).multiply(turn).multiply(parentTurn).multiply(rest),
  };
}

export async function createCharacter(name) {
  // Several people can share a model and differ in their colours.
  const { model, paint } = await loadModel(data.characters.cast[name].model ?? name);
  const root = new THREE.Group();
  root.add(model);
  root.updateMatrixWorld(true);

  const mouth = [];
  const edged = new Set();
  model.traverse((object) => {
    object.frustumCulled = false; // Bones move the mesh away from its resting bounds.
    if (object.isMesh) edged.add(object.material);
    if (object.morphTargetDictionary) mouth.push(object);
  });

  for (const material of edged) addRim(material, 'people');

  function applyData() {
    const { cast, shared } = data.characters;
    root.scale.setScalar(cast[name].height);
    // The same person in other clothes keeps the colours of the first model.
    paint({ ...shared, ...cast[cast[name].as]?.colors, ...cast[name].colors }, (part) => ({ roughness: SMOOTH[part] ?? 0.85 }));
  }
  applyData();
  onDataChange('characters', applyData);

  const node = (part) => model.getObjectByName(part);
  // Shows only the named of the `extras` that this character can put on.
  const wear = (worn = []) => {
    for (const extra of data.characters.cast[name].extras ?? []) node(extra).visible = worn.includes(extra);
  };
  wear();
  const joint = (part) => createJoint(node(part), model);
  const [spine, chest, neck, head] = ['spine', 'chest', 'neck', 'head'].map(joint);
  const limb = (side, letter, upper, lower, end) => {
    const top = joint(upper + letter);
    const angle = top.spread();
    const spread = turned(0, 0, angle);
    const back = spread.clone().invert();
    const middle = joint(lower + letter);
    const tip = end && joint(end + letter);
    const upperRest = middle.start.clone().sub(top.start);
    const lowerRest = tip ? node(`hand${letter}`).getWorldPosition(new THREE.Vector3()).sub(middle.start) : new THREE.Vector3(0, -1, 0);
    const lengths = [upperRest.length(), lowerRest.length()].map((length) => length / root.scale.x);
    upperRest.normalize();
    lowerRest.normalize();

    // Two-bone reach: where the elbow has to go so that the hand meets a point.
    function reach(goal, carried) {
      const from = root.worldToLocal(top.bone.getWorldPosition(new THREE.Vector3()));
      const toward = root.worldToLocal(goal.clone()).sub(from);
      const [a, b] = lengths;
      const distance = clamp(toward.length(), Math.abs(a - b) + 0.01, (a + b) * 0.998);
      toward.normalize();
      const along = (a * a + distance * distance - b * b) / (2 * a * distance);
      const elbowSide = new THREE.Vector3(side * elbow[0], elbow[1], elbow[2]);
      elbowSide.addScaledVector(toward, -elbowSide.dot(toward)).normalize();
      const upper = toward.clone().multiplyScalar(along).addScaledVector(elbowSide, Math.sqrt(Math.max(0, 1 - along * along)));
      const lower = toward.clone().multiplyScalar(distance).addScaledVector(upper, -a).normalize();
      const first = new THREE.Quaternion().setFromUnitVectors(upperRest, upper.applyQuaternion(carried.clone().invert()));
      const second = new THREE.Quaternion().setFromUnitVectors(lowerRest, lower.applyQuaternion(carried.clone().multiply(first).invert()));
      return [first, second];
    }

    // The hand of the resting model: its palm, with the thumb forward and the fingers down.
    const palm = node(`hand${letter}`).getWorldQuaternion(new THREE.Quaternion()).premultiply(model.getWorldQuaternion(new THREE.Quaternion()).invert()).invert().multiply(spread);

    let goal;
    let elbow = ELBOW;
    let hold = 0; // 0 follows the pose, 1 reaches for the goal.
    return {
      which: side > 0 ? 'left' : 'right',
      side,
      hand: node(`hand${letter}`),
      // `shift` in metres and `turn` in degrees: across the palm, up the arm, toward the thumb.
      hold(object, [across, up, thumb], [x, y, z]) {
        object.position.set(-side * across, up, thumb).applyQuaternion(palm).add(PALM);
        object.quaternion.copy(palm).multiply(turned(radians(x), side * radians(y), side * radians(z)));
        this.hand.add(object);
      },
      elbow: middle.bone,
      reachFor(point, toward = ELBOW) {
        if (point) elbow = toward;
        if (point) goal = (goal ?? new THREE.Vector3()).copy(point);
        this.reaching = Boolean(point);
      },
      settle: () => (hold = 1),
      pose([forward, out, twist], bent, carried, rate, dt) {
        const first = turned(-radians(forward), 0, side * radians(out)).multiply(back);
        // The twist happens at the bend, which leads the lower limb to the same
        // place without wringing the clothes at the shoulder.
        const second = spread.clone().multiply(turned(bent, side * radians(twist), 0, 'YXZ')).multiply(back);
        hold = ease(hold, this.reaching ? 1 : 0, rate, dt);
        if (goal && hold > 0.01) {
          const [upper, lower] = reach(goal, carried);
          first.slerp(upper, hold);
          second.slerp(lower, hold);
        }
        top.turn(first);
        middle.turn(second);
      },
      grip: (amount) => tip.turn(spread.clone().multiply(turned(0, 0, -side * radians(amount))).multiply(back)),
    };
  };
  const arms = [limb(1, 'L', 'upperArm', 'foreArm', 'fingers'), limb(-1, 'R', 'upperArm', 'foreArm', 'fingers')];
  const legs = [limb(1, 'L', 'thigh', 'shin'), limb(-1, 'R', 'thigh', 'shin')];
  const eyes = ['L', 'R'].map((letter) => ({ ball: node(`eye${letter}`), upper: node(`lidUpper${letter}`), lower: node(`lidLower${letter}`) }));
  const brows = [1, -1].map((side) => {
    const brow = node(side > 0 ? 'browL' : 'browR');
    return { side, brow, rest: brow.position.clone() };
  });

  const { expressions, poses } = data.characters;
  let [expression, pose] = ['neutral', 'stand'];
  const face = { ...expressions.neutral };
  const angles = structuredClone(poses.stand);
  const gaze = { pitch: 0, turn: 0 };
  const headTurn = { pitch: 0, turn: 0 };
  const leaning = { ahead: 0, side: 0 };
  let target;
  let talking = false;
  let tapping = false;
  let onSyllable;
  let syllableIn = 0;
  let syllable = 0;
  let mouthOpen = 0;
  let walking = 0;
  let step = 0;
  let stride = 0;
  let time = Math.random() * 10; // Two characters never blink or breathe together.
  let blinkIn = 1 + Math.random() * 2;
  let blinkLeft = 0;
  const from = new THREE.Vector3();
  const toward = new THREE.Vector3();

  function look(motion, dt) {
    const wanted = { pitch: 0, turn: 0 };
    if (target) {
      root.worldToLocal(head.bone.getWorldPosition(from));
      from.y += EYE_HEIGHT;
      root.worldToLocal(toward.copy(target)).sub(from);
      wanted.turn = Math.atan2(toward.x, toward.z);
      wanted.pitch = Math.atan2(-toward.y, Math.hypot(toward.x, toward.z));
    }
    const maxHead = radians(motion.maxHeadTurn);
    const maxEye = radians(motion.maxEyeTurn);
    for (const axis of ['pitch', 'turn']) {
      // The head takes more of the turn once the eyes reach their limit.
      const share = clamp(wanted[axis] * motion.headFollow, -maxHead, maxHead);
      const rest = wanted[axis] - share;
      const extra = clamp(rest - clamp(rest, -maxEye, maxEye), -maxHead - share, maxHead - share);
      headTurn[axis] = ease(headTurn[axis], share + extra, motion.poseRate, dt);
      gaze[axis] = ease(gaze[axis], clamp(wanted[axis] - headTurn[axis], -maxEye, maxEye), motion.gazeRate, dt);
    }
  }

  function showFace(open, blink) {
    for (const { ball, upper, lower } of eyes) {
      ball.rotation.set(gaze.pitch, gaze.turn, 0);
      // The lid follows the eye a little when looking up and down.
      const closed = mix(face.lids + Math.max(-0.1, gaze.pitch) * 0.5, 1, blink);
      upper.rotation.x = radians(mix(-62, 32, closed));
      lower.rotation.x = Math.PI + radians(mix(62, -8, mix(face.lowerLids, 0.5, blink) * 0.6));
    }
    for (const { side, brow, rest } of brows) {
      const lift = face.browRaise * 0.011 + face.browUneven * (side > 0 ? 0.012 : -0.004);
      brow.position.set(rest.x - side * Math.max(0, -face.browAngle) * 0.003, rest.y + lift, rest.z - Math.max(0, lift) * 0.3);
      brow.rotation.z = -side * radians(face.browAngle * 17);
    }
    const shape = { open, smile: face.smile, wide: face.mouthWidth, skew: face.skew };
    for (const { morphTargetDictionary, morphTargetInfluences } of mouth) {
      for (const key in shape) morphTargetInfluences[morphTargetDictionary[key]] = shape[key];
    }
  }

  return {
    root,
    wear,
    // From the feet of the standing character.
    eyeHeight: (head.start.y / root.scale.x + EYE_HEIGHT) * root.scale.x,
    hideHead: () => (head.bone.visible = false),
    // Leaves the sleeves empty, for hands of another model.
    hideHands: () => arms.forEach(({ hand }) => hand.scale.setScalar(1e-3)),
    elbow: (side, into) => arms[side === 'left' ? 0 : 1].elbow.getWorldPosition(into),
    setExpression: (next) => (expression = next),
    setPose: (next) => (pose = next),
    lookAt: (point) => (target = point),
    // `heard` is called for every syllable with its strength.
    setTalking(next, heard) {
      talking = next;
      onSyllable = heard;
    },
    // Hands reach for a point in the world, or follow the pose without one. `elbow` is where
    // the elbow points: outward, up and forward.
    reach: (side, point, elbow) => arms[side === 'left' ? 0 : 1].reachFor(point, elbow),
    // Keeps a thing in the hand, as `props` of characters.json says.
    hold(side, object) {
      const { shift, turn } = data.characters.props[object.name];
      arms[side === 'left' ? 0 : 1].hold(object, shift, turn);
    },
    // Degrees the back bends on top of the pose. The head stays upright.
    lean: (ahead, side) => Object.assign(leaning, { ahead, side }),
    hand: (side) => arms[side === 'left' ? 0 : 1].hand,
    headPosition: (into) => head.bone.getWorldPosition(into).add(new THREE.Vector3(0, EYE_HEIGHT, 0)),
    // A point beside the head, in the character's own coordinates.
    headPoint(into, offset) {
      head.bone.updateWorldMatrix(true, false);
      return root.worldToLocal(into.set(...offset).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).add(head.bone.getWorldPosition(from)));
    },
    // Metres per second, moves the legs. The root is moved by the caller.
    setWalking: (speed) => (walking = speed),
    // The fingers of the right hand beat time.
    setTapping: (next) => (tapping = next),
    // Jumps to the current expression and pose, for a cut in a scene.
    settle() {
      const { expressions, poses } = data.characters;
      Object.assign(face, expressions[expression]);
      Object.assign(angles, structuredClone(poses[pose]));
      arms.forEach((arm) => arm.reaching && arm.settle());
      stride = walking > 0 ? 1 : 0;
      look(data.characters.motion, 10);
    },
    update(dt) {
      const { motion } = data.characters;
      time += dt;
      const wantedFace = data.characters.expressions[expression];
      for (const key in face) face[key] = ease(face[key], wantedFace[key], motion.faceRate, dt);
      const wantedPose = data.characters.poses[pose];
      for (const key in angles) {
        if (Array.isArray(angles[key])) angles[key].forEach((angle, i) => (angles[key][i] = ease(angle, wantedPose[key][i], motion.poseRate, dt)));
        else angles[key] = ease(angles[key], wantedPose[key], motion.poseRate, dt);
      }
      look(motion, dt);

      blinkIn -= dt;
      if (blinkIn <= 0) {
        blinkLeft = motion.blinkSeconds;
        blinkIn = motion.blinkEvery * (0.5 + Math.random());
      }
      blinkLeft = Math.max(0, blinkLeft - dt);
      syllableIn -= dt;
      if (talking && syllableIn <= 0) {
        syllableIn = motion.syllableSeconds * (0.7 + Math.random() * 0.7);
        syllable = 0.35 + Math.random() * 0.65;
        onSyllable?.(syllable);
      }
      syllable = Math.max(0, syllable - dt / motion.syllableSeconds / 1.4);
      mouthOpen = ease(mouthOpen, syllable * motion.talkOpen, 26, dt);
      showFace(Math.max(face.open * (talking ? 0.5 : 1), mouthOpen), Math.sin((blinkLeft / motion.blinkSeconds) * Math.PI));

      // Half of every bend happens lower, so the back and the neck curve.
      const breath = Math.sin((time / motion.breathSeconds) * Math.PI * 2) * radians(motion.breathing);
      const [bent, turn, aside] = angles.spine;
      const [lean, twist, tilt] = [bent + leaning.ahead, turn, aside + leaning.side].map((angle) => radians(angle) / 2);
      stride = ease(stride, walking > 0.05 ? 1 : 0, 8, dt);
      step += (walking / motion.strideMetres) * Math.PI * dt;
      const swing = Math.sin(step) * stride;
      model.position.y = -Math.abs(Math.sin(step)) * 0.022 * stride;
      const lowerBack = turned(lean, twist + swing * 0.05, tilt);
      const upperBack = turned(lean - breath, twist - swing * 0.1, tilt);
      spine.turn(lowerBack);
      chest.turn(upperBack);
      const carried = lowerBack.multiply(upperBack);
      chest.bone.updateWorldMatrix(true, true);
      const [nod, side, slant] = [angles.head[0] - leaning.ahead / 2, angles.head[1], angles.head[2] - leaning.side / 2].map(radians);
      const chatter = talking ? Math.sin(time * 5.3) * 0.035 : 0;
      const pitch = (nod + headTurn.pitch + chatter + breath) / 2;
      const yaw = (side + headTurn.turn) / 2;
      neck.turn(turned(pitch, yaw, slant / 2, 'YXZ'));
      head.turn(turned(pitch, yaw, slant / 2, 'YXZ'));
      for (const arm of arms) {
        const [forward, out, twist] = angles[`${arm.which}Arm`];
        arm.pose([forward - arm.side * swing * 24, out, twist], -radians(angles[`${arm.which}Elbow`]), carried, motion.poseRate, dt);
        const beat = tapping && arm.side < 0 ? Math.max(0, Math.sin(time * motion.tapsPerSecond * Math.PI * 2)) * motion.tapDegrees : 0;
        arm.grip(angles[`${arm.which}Grip`] - beat);
      }
      for (const leg of legs) {
        const [forward, out, twist] = angles[`${leg.which}Leg`];
        // The knee bends while the leg swings forward.
        const lift = Math.max(0, Math.cos(step) * leg.side) * stride;
        leg.pose([forward + leg.side * swing * 27 + lift * 12, out, twist], radians(angles[`${leg.which}Knee`] + lift * 46), carried, motion.poseRate, dt);
      }
    },
  };
}
