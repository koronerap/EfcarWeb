// The night scene. It shows either the town or the endless open lot, whose ground and
// markers follow the car in whole tiles.
// Weather blends it from a clear night into a storm.
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { data, onDataChange } from '../data/index.js';
import { setRimSky } from '../picture/rim.js';
import { lightFor } from '../picture/tone.js';
import { onSettingsChange, settings } from '../settings.js';
import { causticUniforms } from '../town/caustics.js';
import { standOn } from './footing.js';
import { createAsphalt, createLot } from './ground.js';
import { mix } from './math.js';
import { createRegionLook } from './region-look.js';
import { createReflection } from './reflection.js';
import { createRoadMarks } from '../town/road-marks.js';
import { createSky } from './sky.js';
import { createSkyline } from './skyline.js';
import { shineOnCoat } from './car-coat.js';
import { createSurroundings } from './surroundings.js';
import { createTownStage } from '../town/stage.js';
import { AROUND_LAYER } from './layers.js';
import { MoonShadow } from './moon-shadow.js';

function createMarkers() {
  const material = new THREE.MeshBasicMaterial();
  const geometry = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  const group = new THREE.Group();
  return {
    group,
    apply({ markers }) {
      group.children[0]?.dispose();
      group.clear();
      material.color.set(markers.color);
      const across = Math.round(markers.range) * 2 + 1;
      const mesh = new THREE.InstancedMesh(geometry, material, across * across);
      const matrix = new THREE.Matrix4().makeScale(markers.radius, markers.radius, markers.radius);
      for (let i = 0; i < mesh.count; i++) {
        matrix.setPosition(((i % across) - (across - 1) / 2) * markers.spacing, 0, (Math.floor(i / across) - (across - 1) / 2) * markers.spacing);
        mesh.setMatrixAt(i, matrix);
      }
      mesh.frustumCulled = false;
      group.add(mesh);
    },
  };
}

const NEAR_MIRRORED = 10; // Metres. Models this near lose nothing when the car mirrors them.

export function createWorld(renderer) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2();
  const reflection = createReflection(renderer);
  const surroundings = createSurroundings(renderer);
  const asphalt = createAsphalt(renderer.capabilities.getMaxAnisotropy(), reflection);
  const lot = createLot(asphalt.materials.lot);
  const lotGroup = new THREE.Group();
  const skyline = createSkyline();
  const sky = createSky();
  const markers = createMarkers();
  const ambient = new THREE.HemisphereLight();
  const moon = new SunLight();
  moon.position.set(6, 12, -5); // Only its direction counts.
  moon.castShadow = true;
  moon.shadow = new MoonShadow();
  moon.shadow.camera.layers.enable(AROUND_LAYER);
  const lampLight = new THREE.PointLight(0xffffff, 0, 16, 1.6);
  let stage;
  let town = {};
  let studio;
  let flash = 0; // Of lightning, from 0 to 1.
  lotGroup.add(lot.mesh, markers.group);
  scene.add(lotGroup, sky.mesh, skyline.mesh, ambient, moon, lampLight);

  // Reflections on paint and glass come from the sky colours.
  const reflections = new THREE.PMREMGenerator(renderer);
  let environment;

  // Clear and storm colours are kept ready so frames only blend them.
  const clear = { zenith: new THREE.Color(), horizon: new THREE.Color() };
  const bright = new THREE.Color();
  const regions = createRegionLook();
  const subject = new THREE.Vector3();
  const size = new THREE.Vector2();
  const storm = { zenith: new THREE.Color(), horizon: new THREE.Color() };

  function applyData() {
    const { world, atmosphere } = data;
    asphalt.applyWorld(world);
    asphalt.applyAtmosphere(atmosphere);
    asphalt.applyCar(data.car);
    asphalt.applySurfaces(data.surfaces);
    lot.apply(world);
    skyline.apply(world);
    markers.apply(world);
    for (const name of ['zenith', 'horizon']) {
      sky.uniforms[name].value.set(world.sky[name]);
      // The data has the colours as they look on the screen, after the film curve.
      for (const [colors, from] of [[clear, world.sky], [storm, atmosphere.storm]]) colors[name].fromArray(lightFor(colors[name].set(from[name]).toArray(), world.light.exposure));
    }
    regions.apply(clear);
    ambient.color.set(world.light.sky);
    ambient.groundColor.set(world.light.ground);
    moon.color.set(world.light.moon);
    renderer.toneMappingExposure = world.light.exposure;

    sky.uniforms.hazeFalloff.value = world.sky.hazeFalloff;
    const skyOnly = new THREE.Scene().add(sky.mesh);
    environment?.dispose();
    environment = sky.plain(() => reflections.fromScene(skyOnly, 0, 0.1, 1000));
    scene.environment = environment.texture;
    scene.add(sky.mesh);
  }
  applyData();
  onDataChange('world', applyData);
  onDataChange('atmosphere', applyData);
  onDataChange('regions', applyData);
  onDataChange('car', () => asphalt.applyCar(data.car));
  onDataChange('surfaces', () => {
    asphalt.applySurfaces(data.surfaces);
    if (town.track) createRoadMarks(town.track, data.surfaces.asphalt);
  });

  function applyEffects() {
    const { range, softness, bias } = data.effects.shadow;
    moon.shadow.camera.far = range;
    moon.shadow.radius = softness;
    moon.shadow.normalBias = bias;
  }
  applyEffects();
  onDataChange('effects', applyEffects);

  function applyGraphics() {
    const { shadows } = settings.graphics;
    const shadowSize = Math.round(settings.graphics.shadowSize);
    renderer.setPixelRatio(Math.min(devicePixelRatio, data.world.maxPixelRatio));
    moon.castShadow = shadows;
    if (moon.shadow.mapSize.x === shadowSize) return;
    // The next drawing makes a new one in the right size.
    moon.shadow.mapSize.setScalar(shadowSize);
    moon.shadow.map?.depthTexture?.dispose();
    moon.shadow.map?.dispose();
    moon.shadow.map = null;
  }
  applyGraphics();
  onDataChange('world', applyGraphics);
  onDataChange('graphics', applyGraphics);
  onSettingsChange(applyGraphics);

  const snap = (value, step) => Math.round(value / step) * step;
  return {
    scene,
    // Pass no track for the open lot, and the kit as well for the town.
    setTrack(track, kit) {
      standOn(track?.terrain);
      if (stage) scene.remove(stage.group);
      // The town takes a moment to build, so it is kept.
      if (track && town.track !== track) {
        town.stage?.dispose();
        town = { track, stage: createTownStage(track, kit, asphalt, renderer) };
      }
      stage = track && town.stage;
      lotGroup.visible = !stage;
      if (stage) scene.add(stage.group);
    },
    update(car, camera, weather, dt) {
      const { world, atmosphere } = data;
      const { tileSize } = world.ground;
      const { spacing } = world.markers;
      lot.mesh.position.set(snap(car.x, tileSize), 0, snap(car.z, tileSize));
      markers.group.position.set(snap(car.x, spacing), 0, snap(car.z, spacing));
      sky.mesh.position.copy(camera.position);

      const level = weather.storm;
      const { colors } = regions.update(stage?.regionsAt, camera.position, dt);
      for (const name of ['zenith', 'horizon']) sky.uniforms[name].value.lerpColors(colors[name], storm[name], level);
      sky.uniforms.hazeFalloff.value = mix(world.sky.hazeFalloff, atmosphere.storm.hazeFalloff, level);
      scene.fog.color.copy(sky.uniforms.horizon.value);
      scene.fog.density = mix(world.fog.density, atmosphere.storm.fogDensity, level) * settings.graphics.fog;
      ambient.intensity = mix(world.light.ambient, atmosphere.storm.ambient, level);
      moon.intensity = mix(world.light.moonStrength, atmosphere.storm.moonStrength, level);
      sky.update(moon, level, dt);
      moon.color.set(world.light.moon);
      if (flash) {
        const { color, land } = data.sky.lightning;
        moon.color.lerp(bright.set(color), flash);
        moon.intensity += land * flash;
        ambient.intensity += land * flash * 0.3;
      }
      causticUniforms.moonOnWater.value.copy(moon.color).multiplyScalar(moon.intensity / Math.PI);
      setRimSky(Math.min(1, ambient.intensity / world.light.ambient));
      skyline.update(camera, world.skyline.brightness * mix(1, atmosphere.storm.skyline, level));
      asphalt.update(weather, dt);

      lampLight.intensity = 0;
      shineOnCoat(stage?.lights ?? [], car);
      moon.shadow.plan(camera, subject.set(car.x, car.y, car.z), data.effects.shadow.farEvery);
      stage?.update(car, camera, renderer.getDrawingBufferSize(size).y * settings.resolution, scene.fog.density, dt);
      if (studio) {
        const [sin, cos] = [Math.sin(car.heading), Math.cos(car.heading)];
        lampLight.color.set(studio.color);
        lampLight.intensity = studio.strength;
        lampLight.position.set(car.x + studio.aside * cos + studio.ahead * sin, car.y + studio.height, car.z - studio.aside * sin + studio.ahead * cos);
        return;
      }
      if (!stage) return;
      const { lamp } = data.roadside;
      lampLight.intensity = stage.lampNear(lampLight.position, lampLight.color, car) * lamp.carLight;
    },
    // The signs and barriers of the drift events, once the town is there.
    get events() {
      return town.stage?.events;
    },
    // The parked cars, the people and the traffic, which arrive after the town.
    addLife: (life, prepare) => town.stage?.addLife(life, prepare),
    // The other cars on the road, once they are there.
    setTraffic: (isOn) => town.stage?.setTraffic(isOn),
    driveTraffic: (player, dt) => town.stage?.drive(player, dt),
    meetTraffic: (player, size) => town.stage?.meet(player, size) ?? { impact: 0 },
    traffic: () => town.stage?.traffic(),
    trafficHits: () => town.stage?.takeHits() ?? [],
    honking: () => town.stage?.honking() ?? [],
    // Leaves out one place of the town, while a story scene shows its own.
    hidePlace: (name) => town.stage?.hide(name),
    holdSignal: (at, colour) => town.stage?.signals.hold(at, colour),
    // Lights up the sky and the town for a moment.
    strike(strike, camera) {
      flash = strike.flash;
      sky.strike(strike, camera);
    },
    // A lamp beside the parked car, while the garage menus are open.
    setStudio(light) {
      studio = light;
    },
    // What shines through the mist. In a room there is none.
    scenery: (weather, terrain) => ({ terrain, moon, fog: scene.fog, storm: weather.storm, look: regions.look }),
    // For the inside of the car, which is a scene of its own.
    lights: { ambient, moon, lamp: lampLight },
    // What paint and glass mirror.
    renderSurroundings(car, hidden, all) {
      const draw = () => surroundings.render(scene, car, hidden, all);
      const { range, size: pixels } = data.effects.surroundings;
      if (stage) stage.within(range, (2 * NEAR_MIRRORED) / pixels, draw);
      else draw();
    },
    withoutSurroundings: surroundings.without,
    // Only dry ground needs no mirror image.
    renderReflection(camera, weather, hidden, car) {
      if (Math.max(weather.wet, data.atmosphere.damp.amount) > 0) reflection.render(scene, camera, [lot.mesh, ...(stage?.below ?? []), ...hidden], car, weather.wet > 0 ? 1 : data.atmosphere.damp.reflectionScale);
    },
  };
}
