// The lamps of a story place, described in story.json.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { AROUND_LAYER } from '../game/layers.js';

export function createLights(scene) {
  const key = new THREE.SpotLight(0xffffff, 0, 0, 0.62, 0.7, 1.7);
  const rim = new THREE.SpotLight(0xffffff, 0, 0, 0.8, 0.8, 1.7);
  const fill = new THREE.PointLight(0xffffff, 0, 9, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(2048);
  key.shadow.normalBias = 0.012;
  key.shadow.camera.near = 0.4;
  key.shadow.radius = 3;
  key.shadow.camera.layers.enable(AROUND_LAYER);
  const lights = { key, rim, fill };
  scene.add(key, key.target, rim, rim.target, fill);
  return {
    use(location, name) {
      for (const [part, light] of Object.entries(lights)) {
        const { color, strength, position, target } = data.story.light[name][part];
        light.color.set(color);
        light.intensity = strength;
        location.localToWorld(light.position.set(...position));
        if (target) location.localToWorld(light.target.position.set(...target));
      }
    },
    remove: () => scene.remove(key, key.target, rim, rim.target, fill),
    add: () => scene.add(key, key.target, rim, rim.target, fill),
  };
}
