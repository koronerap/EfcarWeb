// Everything seen in the open part of the game: the ground, the sea and the
// town around them.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { findCrossings, findStops } from './crossings.js';
import { createBeacons } from './beacons.js';
import { createChimneys } from './chimneys.js';
import { AROUND_LAYER } from '../game/layers.js';
import { createEventStage } from './event-stage.js';
import { glowMaterial, instances } from './glow.js';
import { createKit, signalUniforms } from './kit.js';
import { drawLampShadows } from './lamp-shadows.js';
import { BRIGHTEST, createLightMap, falloffCode, lightUniforms } from './light-map.js';
import { createTownMaterials } from './materials.js';
import { cutIntoPieces } from './pieces.js';
import { createRegions, mainRegion } from './regions.js';
import { createRoadMarks } from './road-marks.js';
import { createSea } from './sea.js';
import { LAMPS, lampsOn, planStops, stopOf } from './signals.js';
import { signLights } from './sign-lights.js';
import { drawSoftLight } from './soft-light.js';
import { createSurfaces } from './surfaces.js';

const POSTS = ['lamp', 'smallLamp', 'floodlight']; // They would stand in their own light.
const SIGNALS = ['trafficLight', 'trafficMast'];

// Every traffic light belongs to the stop line beside it.
function createSignals(kit, town, map) {
  const planned = planStops(findStops(findCrossings(town, map)));
  const lights = SIGNALS.flatMap((name) =>
    kit.places(name).map((spot) => {
      const { elements } = spot.matrix;
      spot.color = new THREE.Color();
      const stop = stopOf({ x: spot.x, z: spot.z, heading: Math.atan2(elements[8], elements[10]) }, planned);
      if (!stop) console.error(`No stop line at the ${name} ${spot.x.toFixed()} ${spot.z.toFixed()}`);
      return { name, spot, stop: stop ?? { turn: 0, offset: 0 } };
    }),
  );
  let time = 0;
  let held;
  return {
    // Keeps the lights of the stop line at { x, z, heading } at one colour, for the
    // story. Without a place they all take turns again.
    hold(at, colour) {
      held = undefined;
      if (!at) return;
      const stop = stopOf({ x: at.x, z: at.z, heading: at.heading + Math.PI }, planned);
      if (stop) held = { stop, lamps: LAMPS[colour] };
    },
    update(dt) {
      time += dt;
      signalUniforms.darkLamp.value = data.signals.dark;
      for (const light of lights) {
        const lamps = light.stop === held?.stop ? held.lamps : lampsOn(time, light.stop, data.signals);
        if (lamps !== light.lamps) kit.light(light.name, light.spot, (light.lamps = lamps));
      }
    },
  };
}

export function createTownStage(town, { kinds = {}, events: models } = {}, asphalt, renderer) {
  const { map } = data;
  const group = new THREE.Group();
  const materials = createTownMaterials(asphalt.uniforms.wet, map);
  createRoadMarks(town, data.surfaces.asphalt);
  const surfaces = createSurfaces(town, map);
  const sea = createSea(map, town.shore);
  const kit = createKit(kinds, map, materials.kit, town.terrain);
  const signals = createSignals(kit, town, map);
  const events = createEventStage(models, materials.kit);
  const below = [];
  for (const [name, geometry] of Object.entries(surfaces)) {
    for (const piece of cutIntoPieces(geometry, map.pieceSize)) {
      const mesh = new THREE.Mesh(piece, { asphalt: asphalt.materials.town, paint: asphalt.materials.paint }[name] ?? materials[name]);
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      if (name === 'paint') mesh.renderOrder = 0.5; // After the ground, before the skid marks.
      if (name === 'rails') mesh.renderOrder = 0.6; // Over the painted lines.
      if (name !== 'barrier') below.push(mesh);
      group.add(mesh);
    }
  }
  below.push(sea.mesh);
  group.add(sea.mesh, kit.group, events.group);

  // The lights stand where the lamps, shops and signs were placed.
  const lights = [];
  const regionsAt = createRegions(town.roads);
  const lampOf = (x, z) => data.regions.looks[mainRegion(regionsAt(x, z, 0))].lamp;
  // Street lamps have no colour of their own but the one of their region.
  const shine = (kind, light) => {
    for (const { matrix } of kit.places(kind)) {
      const at = new THREE.Vector3(...light.at).applyMatrix4(matrix);
      lights.push({ color: light.color ?? lampOf(at.x, at.z), ...light, x: at.x, y: at.y, z: at.z });
    }
  };
  for (const [kind, light] of Object.entries(map.lights)) shine(kind, light);
  // Models with colours of their own, such as the cars on show, have no signs.
  for (const [kind, { parts, colors }] of Object.entries(kinds)) if (!colors) for (const light of signLights(parts, map)) shine(kind, light);
  const eye = new THREE.Camera(); // The shaders know where everything is, but not on which layer.
  eye.layers.enable(AROUND_LAYER);
  createLightMap(town, lights, map.lamps, (area, sources) =>
    drawLampShadows(
      renderer,
      { area, cell: map.lamps.shadowCell, lampSize: map.lamps.size, terrain: town.terrain, lights: sources, falloff: falloffCode },
      (materialFor) => kit.drawAll(renderer, eye, POSTS, materialFor),
      ({ shadows, ...heights }) =>
        drawSoftLight(renderer, {
          ...heights,
          area,
          spread: map.lamps.thrownFar,
          brightest: BRIGHTEST,
          uniforms: { townLight: lightUniforms.townLight, shadows: { value: shadows }, shade: { value: map.lamps.shade } },
          lampLight: `uniform sampler2D townLight, shadows; uniform float shade;
            vec3 lightAt(vec2 at) {
              vec2 spot = (at - area.xy) / area.zw;
              vec3 root = texture2D(townLight, spot).rgb;
              return root * root * ${BRIGHTEST.toFixed(1)} * mix(1.0, texture2D(shadows, spot).r, shade);
            }`,
        }),
    ),
  );

  const glow = glowMaterial();
  const { lamp } = data.roadside;
  glow.uniforms.color.value.set('#ffffff');
  glow.uniforms.size.value = lamp.glowSize;
  glow.uniforms.strength.value = lamp.glow;
  const shining = lights.filter((light) => light.halo);
  const glows = instances(new THREE.PlaneGeometry(1, 1), glow, shining);
  const own = new THREE.Color();
  shining.forEach(({ color }, i) => glows.setColorAt(i, own.set(color)));
  glows.renderOrder = 2;
  glows.frustumCulled = false;
  group.add(glows);

  const beacons = createBeacons(kit, map);
  const chimneys = createChimneys(kit, map);
  group.add(beacons.mesh, chimneys.mesh);

  return {
    signals,
    group,
    below,
    regionsAt,
    events,
    within: (metres, error, draw) => kit.within(metres, error, () => events.within(metres, error, draw)),
    // A story scene shows its own model of a place, and no events.
    hide(name) {
      kit.hide(name);
      events.group.visible = !name;
    },
    // Position and colour of the lamp light that shines on the car.
    lampNear(target, shade, car) {
      let nearest = Infinity;
      for (const { x, y, z, radius, color } of shining) {
        const distance = Math.hypot(x - car.x, z - car.z) / radius;
        if (distance < nearest) {
          nearest = distance;
          target.set(x, y, z);
          shade.set(color);
        }
      }
      return Math.max(0, 1 - nearest * nearest);
    },
    update(car, camera, height, fogDensity, dt) {
      sea.update(car, dt);
      const range = Math.sqrt(-Math.log(map.view)) / fogDensity;
      kit.update(car.x, car.z, range, camera, height);
      signals.update(dt);
      events.update(car, camera, height, range, fogDensity, dt);
      glow.uniforms.fogDensity.value = fogDensity * map.lamps.fog;
      beacons.update(car, fogDensity, dt);
      chimneys.update(car, fogDensity, dt);
    },
    dispose() {
      kit.dispose();
      events.dispose();
      glows.dispose();
      group.traverse((object) => object.geometry?.dispose());
      sea.mesh.material.dispose();
      glow.dispose();
      beacons.mesh.material.dispose();
      chimneys.mesh.material.dispose();
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
