// The people of the streets: the extras of the story. Their walk and their gestures are
// recorded once from the rigged characters, so that a whole street of them moves in a
// single drawing for each kind of person.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { mix } from '../game/math.js';
import { createCharacter } from '../story/character.js';

const WALK_FRAMES = 24; // Of two steps.
const WALK_SPEED = 1.3; // Metres per second. The legs move by the way, so any speed will do.
const JOIN = 0.2; // The share of a recording that melts into its beginning.
const PATIENCE = 6; // Milliseconds of work before the game draws its next frame.
export const ROW = 12; // Numbers for each bone: the upper three rows of its matrix.

// Lets the game go on whenever the work has taken long enough.
function createBreaks() {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < PATIENCE) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    since = performance.now();
  };
}

// The meshes of a character at rest, with the bones that move every corner. A mesh without
// bones, such as an eye, counts as a bone of its own.
async function readBody(root, tinted, rest) {
  const movers = []; // Each writes its matrix of the moment.
  const slots = new Map();
  const slotOf = (key, mover) => {
    if (!slots.has(key)) slots.set(key, movers.push(mover) - 1);
    return slots.get(key);
  };
  const parts = [];
  let tint;
  const meshes = [];
  root.traverseVisible((mesh) => mesh.isMesh && meshes.push(mesh));
  for (const mesh of meshes) {
    await rest();
    const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(mesh.geometry.index);
    const [places, ways] = [new Float32Array(position.count * 3), new Float32Array(position.count * 3)];
    const [bones, shares] = [new Uint8Array(position.count * 4), new Float32Array(position.count * 4)];
    const at = new THREE.Vector3();
    const own = mesh.isSkinnedMesh ? undefined : slotOf(mesh.uuid, (into) => into.copy(mesh.matrixWorld));
    const { skeleton, bindMatrix } = mesh;
    const known = [];
    const slot = (bone) => (known[bone] ??= slotOf([skeleton.uuid, bone, ...bindMatrix.elements].join(), (into) => into.multiplyMatrices(skeleton.bones[bone].matrixWorld, skeleton.boneInverses[bone]).multiply(bindMatrix)));
    for (let i = 0; i < position.count; i++) {
      // With the shape of the mouth, but without the bones, which a skinned mesh would add.
      THREE.Mesh.prototype.getVertexAttribute.call(mesh, 'position', i, at).toArray(places, i * 3);
      at.fromBufferAttribute(normal, i).normalize().toArray(ways, i * 3);
      if (own !== undefined) {
        bones[i * 4] = own;
        shares[i * 4] = 1;
        continue;
      }
      let sum = 0;
      for (let n = 0; n < 4; n++) sum += skinWeight.getComponent(i, n);
      for (let n = 0; n < 4; n++) {
        const share = skinWeight.getComponent(i, n) / (sum || 1);
        if (share > 0) bones[i * 4 + n] = slot(skinIndex.getComponent(i, n));
        shares[i * 4 + n] = share;
      }
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(ways, 3));
    geometry.setAttribute('boneIndex', new THREE.BufferAttribute(bones, 4));
    geometry.setAttribute('boneShare', new THREE.BufferAttribute(shares, 4));
    const { name, color } = mesh.material;
    const shade = `#${color.getHexString()}`;
    if (name === tinted) tint = shade;
    parts.push({ geometry, name, color: name === tinted ? '#ffffff' : shade });
  }
  return { parts, tint, movers };
}

// Writes down every bone in `count` frames, `step` seconds apart. The end melts into the
// beginning, so that it can go on for ever.
async function record(character, movers, count, step, rest, before = () => {}) {
  const extra = Math.round(count * JOIN);
  const frames = new Float32Array((count + extra) * movers.length * ROW);
  const matrix = new THREE.Matrix4();
  for (let frame = 0; frame < count + extra; frame++) {
    await rest();
    before(frame % count);
    character.update(step);
    character.root.updateMatrixWorld(true);
    movers.forEach((mover, n) => {
      mover(matrix);
      const { elements } = matrix;
      const at = (frame * movers.length + n) * ROW;
      for (let row = 0; row < 3; row++) for (let column = 0; column < 4; column++) frames[at + row * 4 + column] = elements[column * 4 + row];
    });
  }
  const size = movers.length * ROW;
  for (let i = 0; i < extra * size; i++) frames[i] = mix(frames[count * size + i], frames[i], Math.floor(i / size) / extra);
  return { count, frames: frames.slice(0, count * size) };
}

// One member of the cast: the parts of a model for the kit with their bones, the walk and the
// `groups` that this person stands or sits in. The `tinted` part is white, since everybody
// brings a colour for it.
export async function loadPerson(who, { tinted, faces, groups, framesPerSecond }) {
  const rest = createBreaks();
  const character = await createCharacter(who);
  character.setExpression(faces[who]);
  character.setPose('stand');
  character.settle();
  character.update(0);
  character.root.updateMatrixWorld(true);
  const { parts, tint, movers } = await readBody(character.root, tinted, rest);
  const moves = {};
  const { strideMetres } = data.characters.motion;
  character.setWalking(WALK_SPEED);
  character.settle();
  moves.walk = { ...(await record(character, movers, WALK_FRAMES, (strideMetres * 2) / WALK_SPEED / WALK_FRAMES, rest)), metres: strideMetres * 2 };
  character.setWalking(0);
  for (const [name, { poses, seconds, talks, who: own }] of Object.entries(groups)) {
    if (own !== who) continue;
    character.setTalking(Boolean(talks));
    character.setPose(poses[0]);
    character.settle();
    const count = Math.round(seconds * framesPerSecond);
    moves[name] = { ...(await record(character, movers, count, 1 / framesPerSecond, rest, (frame) => character.setPose(poses[Math.floor((frame / count) * poses.length)]))), seconds };
  }
  return { parts, tint, bones: movers.length, moves };
}

// Writes the bones of a moment of a recording, `share` from 0 to 1 of the way through it.
export function writeBones({ count, frames }, bones, share, into, at) {
  const size = bones * ROW;
  const spot = (share - Math.floor(share)) * count;
  const first = Math.floor(spot) % count;
  const [a, b, t] = [first * size, ((first + 1) % count) * size, spot - Math.floor(spot)];
  for (let i = 0; i < size; i++) into[at + i] = frames[a + i] + (frames[b + i] - frames[a + i]) * t;
}
