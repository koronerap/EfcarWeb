// Red lamps on tall things, which go on and off so that low planes see them.
// `beacons` in map.json says where they are on their models.
import * as THREE from 'three';
import { glowMaterial, instances } from './glow.js';

const smooth = (t) => t * t * (3 - 2 * t);

// 0 to 1 at a time in seconds. The lamp warms up and cools down over a tenth of a turn.
export function beaconAt(time, { seconds, litShare }) {
  const at = (time / seconds) % 1;
  const ramp = (value) => smooth(Math.min(1, Math.max(0, value / 0.1)));
  return ramp(at) * ramp(litShare - at);
}

// The points of map.json on every place of their models.
export function pointsOn(kit, spots) {
  return Object.entries(spots).flatMap(([name, texts]) =>
    kit.places(name).flatMap(({ matrix }) => texts.map((text) => new THREE.Vector3(...text.split(' ').map(Number)).applyMatrix4(matrix))),
  );
}

export function createBeacons(kit, { beacons }) {
  const material = glowMaterial();
  const points = pointsOn(kit, beacons.at);
  const mesh = instances(new THREE.PlaneGeometry(1, 1), material, points);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  let time = 0;
  return {
    mesh,
    update(car, fogDensity, dt) {
      time = (time + dt) % beacons.seconds;
      const { color, size, strength, fogDensity: fog } = material.uniforms;
      color.value.set(beacons.color);
      // Far away they grow, so that they can still be made out from the town.
      size.value = beacons.size + beacons.growth * Math.min(...points.map(({ x, z }) => Math.hypot(x - car.x, z - car.z)), 1e4);
      strength.value = beacons.strength * beaconAt(time, beacons);
      fog.value = fogDensity * beacons.fog;
    },
  };
}
