// Everything seen in the open part of the game: the ground, the sea and the
// town around them.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { createEventStage } from './event-stage.js';
import { glowMaterial, instances } from './glow.js';
import { createKit } from './kit.js';
import { createLightMap, lightUniforms } from './light-map.js';
import { createTownMaterials } from './materials.js';
import { createRoadMarks } from './road-marks.js';
import { createSea } from './sea.js';
import { createSurfaces } from './surfaces.js';

export function createTownStage(town, { kinds = {}, events: models } = {}, asphalt) {
  const { map } = data;
  const group = new THREE.Group();
  const materials = createTownMaterials(asphalt.uniforms.wet, map);
  createRoadMarks(town, data.surfaces.asphalt);
  const surfaces = createSurfaces(town, map);
  const sea = createSea(map, town.shore);
  const kit = createKit(kinds, map, materials.kit, town.terrain);
  const events = createEventStage(models, materials.kit);
  const below = [];
  for (const [name, geometry] of Object.entries(surfaces)) {
    const mesh = new THREE.Mesh(geometry, { asphalt: asphalt.materials.town, paint: asphalt.materials.paint }[name] ?? materials[name]);
    mesh.name = name;
    mesh.receiveShadow = true;
    if (name === 'paint') mesh.renderOrder = 0.5; // After the ground, before the skid marks.
    if (name !== 'barrier') below.push(mesh);
    group.add(mesh);
  }
  below.push(sea.mesh);
  group.add(sea.mesh, kit.group, events.group);

  // The lights stand where the lamps, shops and signs were placed.
  const lights = [];
  for (const [kind, light] of Object.entries(map.lights)) {
    for (const { matrix } of kit.places(kind)) {
      const at = new THREE.Vector3(...light.at).applyMatrix4(matrix);
      lights.push({ ...light, x: at.x, y: at.y, z: at.z });
    }
  }
  createLightMap(town, lights);
  lightUniforms.lampStrength.value = map.lamps.strength;

  const glow = glowMaterial();
  const { lamp } = data.roadside;
  glow.uniforms.color.value.set(lamp.color);
  glow.uniforms.size.value = lamp.glowSize;
  glow.uniforms.strength.value = lamp.glow;
  const shining = lights.filter((light) => light.halo);
  const glows = instances(new THREE.PlaneGeometry(1, 1), glow, shining);
  glows.renderOrder = 2;
  glows.frustumCulled = false;
  group.add(glows);

  return {
    group,
    below,
    events,
    within: kit.within,
    // A story scene shows its own model of a place, and no events.
    hide(name) {
      kit.hide(name);
      events.group.visible = !name;
    },
    // Position of the lamp light that shines on the car.
    lampNear(target, car) {
      let nearest = Infinity;
      for (const { x, y, z, radius } of shining) {
        const distance = Math.hypot(x - car.x, z - car.z) / radius;
        if (distance < nearest) {
          nearest = distance;
          target.set(x, y, z);
        }
      }
      return Math.max(0, 1 - nearest * nearest);
    },
    update(car, fogDensity, dt) {
      sea.update(car, dt);
      const range = Math.sqrt(-Math.log(map.view)) / fogDensity;
      kit.update(car.x, car.z, range);
      events.update(car, range, fogDensity, dt);
      glow.uniforms.fogDensity.value = fogDensity * map.lamps.fog;
    },
    dispose() {
      kit.dispose();
      events.dispose();
      glows.dispose();
      group.traverse((object) => object.geometry?.dispose());
      sea.mesh.material.dispose();
      glow.dispose();
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
