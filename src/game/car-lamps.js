// The lamps of the car. Every headlight and every tail light throws its own light, from
// where the model of the vehicle has it.
import * as THREE from 'three';

const AHEAD = 0.12; // Metres from the lens to where the light starts, so it misses the car.
const HAZE_DIP = 0.04; // Rain and mist shine higher up than the road, metres down per metre.

// For everything else the headlights shine through, such as rain and mist.
export const beamUniforms = {
  beamPositions: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  beamDirection: { value: new THREE.Vector3(0, 0, 1) },
};
export const declareBeams = `uniform vec3 beamPositions[2]; uniform vec3 beamDirection;
// The light of both headlights at a place, 1 right in front of one of them.
float beamsAt(vec3 place) {
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 off = place - beamPositions[i];
    float away = length(off);
    sum += smoothstep(0.86, 0.985, dot(off / max(away, 0.01), beamDirection)) / (1.0 + away * away * 0.02);
  }
  return sum * 0.6;
}`;

// The middle of the left lamp of a pair. The right one is its mirror image.
export function findLamp(pair, material) {
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  pair.updateMatrixWorld(true);
  const back = pair.parent ? pair.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
  pair.traverse((object) => {
    if (object.material?.name !== material) return;
    const { position } = object.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      corner.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld).applyMatrix4(back);
      if (corner.x > 0) box.expandByPoint(corner);
    }
  });
  return box.getCenter(new THREE.Vector3());
}

export function createCarLamps(root, body) {
  const pair = (parent, options) => [1, -1].map(() => {
    const light = new THREE.SpotLight(0xffffff, 1, ...options);
    parent.add(light, light.target);
    return light;
  });
  const front = pair(body, []);
  const rear = pair(root, [6, 1.1, 1, 1.5]);
  const side = (i) => (i ? -1 : 1);
  let tail = new THREE.Vector3();
  let head = new THREE.Vector3();

  return {
    // `lamps` are the places of the left headlight and the left tail light. The beams point
    // down by `dip` and apart by `outward`, metres per metre, or they would dazzle every wall.
    place(lamps, { strength, range, fade, spread, softness, dip, outward }, color) {
      ({ head, tail } = lamps);
      front.forEach((light, i) => {
        light.color.set(color);
        light.intensity = strength;
        light.distance = range;
        light.decay = fade;
        light.angle = THREE.MathUtils.degToRad(spread);
        light.penumbra = softness;
        light.position.set(side(i) * head.x, head.y, head.z + AHEAD);
        light.target.position.set(side(i) * (head.x + outward), head.y - dip, head.z + AHEAD + 1);
      });
    },
    // The light behind the car comes from its tail lights, or from the `pipes` of the
    // exhaust while they burn.
    shine(color, intensity, pipes) {
      rear.forEach((light, i) => {
        light.color.set(color);
        light.intensity = intensity;
        if (pipes) light.position.copy(pipes[i]);
        else light.position.set(side(i) * tail.x, tail.y, tail.z - AHEAD);
        light.target.position.set(light.position.x, 0, light.position.z - 1.9);
      });
    },
    update() {
      root.updateWorldMatrix(true, false);
      const { beamPositions, beamDirection } = beamUniforms;
      beamPositions.value.forEach((at, i) => root.localToWorld(at.set(side(i) * head.x, head.y, head.z + AHEAD)));
      beamDirection.value.set(0, -HAZE_DIP, 1).normalize().transformDirection(root.matrixWorld);
    },
  };
}
