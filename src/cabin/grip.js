// How a hand closes around something. Everything is in the coordinates of the
// left hand in art/hands.blend: fingers along -y, palm toward -x, thumb at +z.
// The right hand is its mirror image.
import * as THREE from 'three';
import { clamp } from '../game/math.js';

export const FINGERS = ['index', 'middle', 'ring', 'little'];
const TURN = Math.PI * 2;
const MOST = 1.95; // Radians a joint can bend.
const FLAT = 0.06; // How far straight fingers bend back.
const PRESSED = 0.75; // Where on the way to its seat for a grip the palm presses.
const AXIS = new THREE.Vector3(0, 0, 1);

// The way from a joint past a circle it has to touch, the shorter way round or
// the other one. Inside the circle it leaves as straight as it can.
function past(from, middle, radius, side) {
  const x = middle.x - from.x;
  const y = middle.y - from.y;
  return Math.atan2(y, x) + side * Math.asin(Math.min(1, radius / Math.max(Math.hypot(x, y), 1e-6)));
}

// The angles of a finger in the plane across the grip. Every bone lies against
// the circle, so the finger wraps around it. -PI / 2 is a straight finger.
function wrap({ joints, lengths, radii }, middle, radius, side, straight) {
  const at = { x: joints[0].x, y: joints[0].y };
  let last = straight;
  return lengths.map((length, i) => {
    const flesh = (radii[i] + radii[i + 1]) / 2;
    // The thumb bends the other way.
    let bend = side * (last - past(at, middle, radius + flesh, side));
    bend -= Math.round(bend / TURN) * TURN;
    last -= side * clamp(bend, i ? 0 : -0.35, MOST);
    at.x += Math.cos(last) * length;
    at.y += Math.sin(last) * length;
    return last;
  });
}

export function createGrips(rig, bones) {
  const { palm, seat } = rig.userData;
  rig.updateWorldMatrix(true, true);
  const inverse = rig.matrixWorld.clone().invert();
  const place = (bone) => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
  const turnOf = (bone) => bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(rig.getWorldQuaternion(new THREE.Quaternion()).invert());
  const digits = Object.fromEntries([...FINGERS, 'thumb'].map((name) => {
    const chain = [1, 2, 3].map((k) => bones[`${name}${k}`]);
    const joints = chain.map(place);
    // Blender's bones run along their own y axis.
    const rests = chain.map(turnOf);
    const ways = rests.map((rest) => new THREE.Vector3(0, 1, 0).applyQuaternion(rest));
    const lengths = [joints[0].distanceTo(joints[1]), joints[1].distanceTo(joints[2])];
    lengths.push(lengths[1] * 0.84);
    return [name, { chain, joints, rests, ways, lengths, radii: rig.userData[name] }];
  }));
  const wrist = turnOf(bones.palm);

  // Turns ways in the hand into turns of the bones.
  function pose(turns) {
    const result = {};
    for (const [name, { rests }] of Object.entries(digits)) {
      let parent = wrist;
      turns[name].forEach((turn, i) => {
        const now = turn.clone().multiply(rests[i]);
        result[`${name}${i + 1}`] = parent.clone().invert().multiply(now);
        parent = now;
      });
    }
    return result;
  }

  // `radiusAt` is the size of the thing beside each finger and `middleAt` where its middle is.
  function close(radiusAt, middleAt, thumbDrift) {
    const turns = {};
    for (const name of FINGERS) {
      const digit = digits[name];
      const { z } = digit.joints[0];
      const angles = wrap(digit, middleAt(z), radiusAt(z), 1, -Math.PI / 2);
      turns[name] = digit.ways.map((way, i) => {
        // First next to its neighbours, then bent.
        const flat = way.clone().setZ(0).normalize();
        const bent = new THREE.Quaternion().setFromAxisAngle(AXIS, angles[i] - Math.atan2(flat.y, flat.x));
        return bent.multiply(new THREE.Quaternion().setFromUnitVectors(way, flat));
      });
    }
    // The thumb meets the fingers from the other side. Its ball stays where it is.
    const { joints, lengths, radii, ways } = digits.thumb;
    const { z } = joints[1];
    const first = Math.atan2(ways[0].y, ways[0].x);
    const angles = wrap({ joints: joints.slice(1), lengths: lengths.slice(1), radii: radii.slice(1) }, middleAt(z), radiusAt(z), -1, first);
    turns.thumb = ways.map((way, i) => {
      if (!i) return new THREE.Quaternion();
      const toward = new THREE.Vector3(Math.cos(angles[i - 1]), Math.sin(angles[i - 1]), thumbDrift).normalize();
      return new THREE.Quaternion().setFromUnitVectors(way, toward);
    });
    return pose(turns);
  }

  const open = pose(Object.fromEntries(Object.entries(digits).map(([name, { ways }]) => [name, ways.map(() => new THREE.Quaternion())])));
  // Straight fingers, a little apart.
  const flat = pose(Object.fromEntries(Object.entries(digits).map(([name, { ways }]) => {
    if (name === 'thumb') return [name, ways.map(() => new THREE.Quaternion())];
    const straight = new THREE.Vector3(FLAT, -1, ways[0].z).normalize();
    return [name, ways.map((way) => new THREE.Quaternion().setFromUnitVectors(way, straight))];
  })));
  return {
    open, // As the hand rests.
    // Pressed on a pipe that runs under the palm, with nothing around it.
    palm: (radius) => ({ middle: new THREE.Vector3(-palm - radius, seat * PRESSED, 0), fingers: flat }),
    // Around a pipe across the palm. A steering wheel bends away from the palm.
    // `middle` is where the pipe goes through the hand.
    pipe(radius, bend = Infinity) {
      const middle = new THREE.Vector3(-palm - radius, seat, 0);
      return { middle, fingers: close(() => radius, (z) => ({ x: middle.x - (z * z) / 2 / bend, y: middle.y }), 0.12) };
    },
    // Over a knob that lies in the palm.
    knob(radius) {
      const middle = new THREE.Vector3(-palm - radius * 0.9, seat + 0.018, 0.004);
      const across = (z) => Math.sqrt(Math.max((radius * 0.45) ** 2, radius ** 2 - (z - middle.z) ** 2));
      return { middle, fingers: close(across, () => middle, 0) };
    },
  };
}
