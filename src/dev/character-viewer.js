// Shows the story characters in the game's own world. Open /characters.html
// while running `npm start`. Not part of the public build.
import './character-viewer.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { data, onDataChange } from '../data/index.js';
import { createWeather } from '../game/atmosphere.js';
import { createCarModel } from '../game/car-model.js';
import { createCarState } from '../game/driving.js';
import { createWorld } from '../game/world.js';
import { createPicture } from '../picture/picture.js';
import { createCharacter } from '../story/character.js';
import { createLights } from '../story/lights.js';
import { createKlodFace } from '../story/klod-face.js';
import { loadPlace } from '../story/place.js';
import { createPanel } from './panel.js';

const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('#view') });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
const picture = createPicture(renderer);
const world = createWorld(renderer);
world.setTrack(null);
const weather = createWeather();
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const car = Object.assign(createCarState(), { x: 0.4, z: -3.4, heading: 1.9, travel: 1.9 });
const carModel = await createCarModel();
carModel.update(car, idle, 0);
const center = Object.assign(createCarState(), { x: 0, z: 0 });

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 1200);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;

const names = Object.keys(data.characters.cast);
const cast = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await createCharacter(name)])));
names.forEach((name, i) => {
  cast[name].root.position.x = (i - (names.length - 1) / 2) * -1.1;
  world.scene.add(cast[name].root);
});

const lights = { key: new THREE.SpotLight(), rim: new THREE.SpotLight() };
for (const light of Object.values(lights)) {
  Object.assign(light, { angle: 0.7, penumbra: 0.8, decay: 1.6, castShadow: true });
  light.shadow.mapSize.setScalar(2048);
  light.shadow.normalBias = 0.01;
  light.shadow.camera.near = 0.5;
  light.target.position.set(0, 1.2, 0);
  world.scene.add(light, light.target);
}
function applyLight() {
  for (const [name, light] of Object.entries(lights)) {
    const { color, strength, position } = data.characters.light[name];
    light.color.set(color);
    light.intensity = strength;
    light.position.set(...position);
  }
}
applyLight();
onDataChange('characters', applyLight);
world.scene.add(carModel.root);

// The places of the story with the people who belong there.
const places = { ward: new THREE.Group(), hospital: new THREE.Group(), office: new THREE.Group() };
const placeLights = createLights(world.scene);
placeLights.remove();
const [ward, hospital, stretcher, office, klod, cart, movingBox] = await Promise.all(['ward', 'hospital', 'stretcher', 'office', 'klod', 'cart', 'movingBox'].map(loadPlace));
places.ward.add(ward);
places.hospital.add(hospital, stretcher);
places.office.add(office, klod, cart, movingBox);
klod.position.copy(office.getObjectByName('klodPlace').position);
movingBox.position.copy(office.getObjectByName('boxPlace').position).y += 0.125;
cart.position.set(-1.9, 0, 0.9);
cart.rotation.y = 0.9;
const klodFace = createKlodFace(klod);
// Who stands where in a place without a patient: x, z and the way they face.
const visitors = { office: { boss: [-1.35, 0.35, 50], efe: [1.1, 0.55, -75], tolga: [-2.6, 1.5, 60] } };
for (const place of Object.values(places)) {
  place.position.y = place === places.office ? 40 : 0.05; // An upper floor, or just above the grass.
  place.visible = false;
  world.scene.add(place);
}
const patients = { ward: ['nazimGown', ward], hospital: ['nazim', stretcher] };
const helpers = { ward: ['efe', [0.95, 0.35, -115]], hospital: ['tolgaPorter', [0, -1.42, 0]] };
const anchorAt = new THREE.Vector3();
function enter(name) {
  state.place = name;
  names.forEach((who, i) => {
    world.scene.add(cast[who].root);
    cast[who].root.position.set((i - (names.length - 1) / 2) * -1.1, 0, 0);
    cast[who].root.rotation.y = 0;
    cast[who].root.visible = name === 'none';
    for (const side of ['left', 'right']) cast[who].reach(side, null);
  });
  carModel.root.visible = name === 'none';
  for (const [key, place] of Object.entries(places)) place.visible = key === name;
  for (const light of Object.values(lights)) light.visible = name === 'none';
  if (name === 'none') return placeLights.remove();
  placeLights.add();
  placeLights.use(places[name], name);
  if (visitors[name]) {
    for (const [who, [x, z, heading]] of Object.entries(visitors[name])) {
      places[name].add(cast[who].root);
      cast[who].root.visible = true;
      cast[who].root.position.set(x, 0, z);
      cast[who].root.rotation.y = THREE.MathUtils.degToRad(heading);
    }
    orbit.target.set(-0.1, 1.05, -0.4).add(places[name].position);
    camera.position.set(0.5, 1.6, 3.4).add(places[name].position);
    return;
  }
  const [patient, bed] = patients[name];
  const [helper, [x, z, heading]] = helpers[name];
  for (const who of [patient, helper]) {
    places[name].add(cast[who].root);
    cast[who].root.visible = true;
  }
  cast[patient].root.position.copy(bed.getObjectByName('patient').position);
  cast[helper].root.position.set(x, 0, z);
  cast[helper].root.rotation.y = THREE.MathUtils.degToRad(heading);
  orbit.target.set(0, 1.1, -0.3);
  camera.position.set(name === 'ward' ? -1.9 : 1.15, 1.75, name === 'ward' ? 2.4 : 2.9);
}

const state = { mood: 'calm', place: 'none', shot: 'both', expression: 'neutral', pose: 'stand', talk: false, look: true };
function frame(shot) {
  const who = cast[shot];
  const height = who ? 1.6 * data.characters.cast[shot].height : 0.95;
  orbit.target.set(who ? who.root.position.x : 0, height, 0);
  camera.position.copy(orbit.target).add(who ? new THREE.Vector3(0.25, 0.04, 1.15) : new THREE.Vector3(0.6, 0.35, 4.6));
}
function apply() {
  for (const character of Object.values(cast)) {
    character.setExpression(state.expression);
    character.setPose(state.pose);
    character.setTalking(state.talk);
    character.lookAt(state.look ? camera.position : null);
  }
  klodFace.setMood(state.mood);
  klodFace.setTalking(state.talk);
  if (!patients[state.place]) return;
  cast[patients[state.place][0]].setPose('recline');
  cast[helpers[state.place][0]].setPose('stand');
  if (state.place === 'hospital') {
    stretcher.updateWorldMatrix(true, true);
    for (const side of ['left', 'right']) cast.tolgaPorter.reach(side, stretcher.getObjectByName(`handle${side === 'left' ? 'Left' : 'Right'}`).getWorldPosition(anchorAt).clone());
  }
}

const controls = document.querySelector('#controls');
const refreshers = [];
function row(label, options, isOn, choose) {
  const line = document.createElement('div');
  line.append(Object.assign(document.createElement('span'), { textContent: label }));
  const buttons = options.map((option) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: option });
    button.addEventListener('click', () => {
      choose(option);
      apply();
      refreshers.forEach((refresh) => refresh());
    });
    line.append(button);
    return button;
  });
  refreshers.push(() => buttons.forEach((button) => (button.ariaPressed = String(isOn(button.textContent)))));
  controls.append(line);
}
row('Place', ['none', ...Object.keys(places)], (option) => state.place === option, enter);
row('Camera', ['both', ...names], (option) => state.shot === option, (option) => frame((state.shot = option)));
row('Expression', Object.keys(data.characters.expressions), (option) => state.expression === option, (option) => (state.expression = option));
row('Pose', Object.keys(data.characters.poses), (option) => state.pose === option, (option) => (state.pose = option));
row('Klod', Object.keys(data.characters.klod.moods), (option) => state.mood === option, (option) => (state.mood = option));
row('Behaviour', ['talk', 'look'], (option) => state[option], (option) => (state[option] = !state[option]));
refreshers.forEach((refresh) => refresh());
frame(state.shot);
apply();

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let previous = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, Math.max(0, now - previous) / 1000);
  previous = now;
  orbit.update();
  for (const character of Object.values(cast)) character.update(dt);
  klodFace.update(dt);
  world.update(center, camera, weather, dt);
  picture.draw(world.scene, camera, { dt });
});

createPanel({ renderer, first: 'characters', readLines: () => [`${renderer.info.render.triangles} triangles`] });
window.viewer = { camera, orbit, cast, carModel }; // For the console.
