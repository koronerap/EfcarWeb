// The car as its driver sees it: the cockpit of the vehicle, art/cockpit_<vehicle>.blend,
// with Efe at the wheel. It is a scene of its own, drawn over the finished picture
// of the road, so it needs no thin depth steps and its lamps cost the road nothing.
// Its coordinates are those of the leaning car body.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { clamp, radians } from '../game/math.js';
import { createSpring } from '../game/spring.js';
import { vehicle } from '../game/vehicles.js';
import { loadModel } from '../models.js';
import { createCharacter } from '../story/character.js';
import { createDials } from './dials.js';
import { createGlass } from './glass.js';
import { loadHands } from './hands.js';
import { createRightHand } from './right-hand.js';

const FORWARD = new THREE.Vector3(0, 0, 1);
const RIGHTWARD = new THREE.Vector3(1, 0, 0);
const LAMP_IN_DROPS = 0.01;
const GRAVITY = 9.81;
const smooth = (amount) => amount * amount * (3 - 2 * amount);

// Colours and how the materials shine.
function finish(part, color) {
  const { glow, finish: shine } = data.cockpit;
  return { ...shine[part], ...(glow[part] && { emissive: color, emissiveIntensity: glow[part] }) };
}

async function loadCockpit(name) {
  const { model, paint } = await loadModel(`cockpit_${name}`);
  const part = (key) => model.getObjectByName(key);
  // A stick turns around its foot, a handle comes out of the dashboard.
  const stick = (key, ...grips) => {
    const object = part(key);
    const grip = grips.map(part).find(Boolean);
    return { object, grip, rest: object.quaternion.clone(), home: object.position.clone(), length: grip.position.length(), pulled: Boolean(object.userData.pull) };
  };
  const wheel = part('wheel');
  model.traverse((object) => {
    object.castShadow = object.receiveShadow = false;
  });
  return {
    name,
    model,
    paint: (color) => paint({ ...data.cockpit.colors, ...data.interiors[name].colors, paint: color }, finish),
    wheel: { object: wheel, rest: wheel.quaternion.clone(), ...part('rim').userData },
    lever: stick('lever', 'leverKnob', 'leverGrip'),
    handbrake: stick('handbrake', 'handbrakeGrip'),
    onlyInside: ['ledge', 'wiper0', 'wiper1', 'wiper2'].map(part).filter(Boolean), // The car has its own.
    panes: ['paneFront', 'paneLeft', 'paneRight'].map(part),
    roof: part('roof'),
    charm: part('charm'),
    dials: createDials(model, name),
    glass: createGlass(model),
    dispose() {
      model.removeFromParent();
      for (const texture of this.dials.textures) texture.dispose();
      model.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
    },
  };
}

export function createCabin({ renderer, picture, model, world, getPaint }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.02, 12);
  const ambient = new THREE.HemisphereLight();
  const moon = new THREE.DirectionalLight();
  const lamp = new THREE.PointLight(0xffffff, 0, 16, 1.6);
  const dash = new THREE.PointLight(0xffffff, 0, 1.4, 1.5);
  scene.add(ambient, moon, moon.target, lamp, dash);

  const toCar = new THREE.Matrix4();
  const turned = new THREE.Quaternion();
  const point = new THREE.Vector3();
  const glow = new THREE.Color();
  const rightHand = createRightHand();
  const swing = { side: createSpring(), ahead: createSpring() };
  let cockpit; // Of the vehicle being driven, once it is loaded.
  let mirrors;
  let mirrorsOf;
  let painted;
  let driver;
  let started = false;
  let coming;
  let tool = 'wheel';
  const moves = { left: 0, right: 0 }; // How often each hand took the rim again.
  const clear = new THREE.Vector3();

  async function loadDriver() {
    const [efe, hands] = await Promise.all([createCharacter('efe'), loadHands()]);
    efe.root.traverse((object) => (object.castShadow = object.receiveShadow = false));
    efe.hideHead(); // The camera is where the eyes are.
    efe.hideHands(); // These have fingers.
    scene.add(efe.root, hands.left.root, hands.right.root);
    const paintHands = () => hands.paint({ skin: data.characters.cast.efe.colors.skin, nails: data.cockpit.hands.nails }, () => data.cockpit.hands.finish);
    paintHands();
    onDataChange('cockpit', paintHands);
    return { efe, ...hands, elbows: { left: new THREE.Vector3(), right: new THREE.Vector3() }, seated: false };
  }

  async function change(name) {
    const [next, person] = await Promise.all([loadCockpit(name), driver ?? loadDriver()]);
    driver ??= person;
    const old = cockpit;
    cockpit = next;
    painted = undefined;
    driver.seated = false;
    paint();
    scene.add(cockpit.model);
    shine(false);
    await picture.compile(scene, camera);
    old?.dispose(); // Only now, so that both can share their shaders.
  }
  // One at a time. The latest vehicle wins.
  function load() {
    started = true;
    if (cockpit?.name === vehicle.name || coming) return coming ?? Promise.resolve();
    coming = change(vehicle.name).finally(() => (coming = undefined));
    return coming;
  }

  function paint() {
    const color = getPaint();
    if (color === painted) return;
    painted = color;
    cockpit.paint(color);
  }
  for (const file of ['cockpit', 'interiors']) {
    onDataChange(file, () => {
      painted = undefined;
      cockpit?.dials.redraw();
    });
  }

  // The mirrors outside are those the car wears.
  function showMirrors() {
    const wanted = `${vehicle.name} ${model.worn.mirrors}`;
    if (wanted === mirrorsOf) return;
    mirrorsOf = wanted;
    mirrors?.removeFromParent();
    mirrors = undefined;
    if (model.worn.mirrors !== 'fender') scene.add((mirrors = model.copyForDriver('mirrors')));
  }

  // What each hand can hold, in the coordinates of the car.
  // `up` is how far around the rim from there, in radians.
  function onWheel(side, up = 0) {
    const { object, rest, reach, radius, hold } = cockpit.wheel;
    const { wrist } = data.cockpit.wheel;
    const angle = radians(side > 0 ? hold : 180 - hold) + side * up;
    const at = new THREE.Vector3(Math.cos(angle) * reach, Math.sin(angle) * reach, 0).applyQuaternion(rest).add(object.position);
    const along = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0).multiplyScalar(side).applyQuaternion(rest);
    return { kind: 'pipe', at, along, radius, bend: reach, wrist };
  }
  // The left hand alone also pushes the rim with its palm, or waits just off it.
  function onWheelAlone({ way, up }) {
    const grip = onWheel(1, up);
    if (way === 'grip') return grip;
    const { tilt, upright, hover } = data.cockpit.wheel.palm;
    const { rest, radius } = cockpit.wheel;
    const { at } = grip;
    const along = new THREE.Vector3(0, 0, -1).applyQuaternion(rest);
    if (way === 'free') return { ...grip, at: at.addScaledVector(along, hover), open: true };
    return { kind: 'palm', at, along, radius, wrist: tilt, up: new THREE.Vector3(0, 1, 0).applyQuaternion(rest), upright };
  }
  function onStick({ grip }, wrist) {
    grip.updateWorldMatrix(true, false);
    const at = grip.getWorldPosition(new THREE.Vector3());
    const along = new THREE.Vector3(0, 1, 0).transformDirection(grip.matrixWorld);
    const knob = grip.name === 'leverKnob';
    return { kind: knob ? 'knob' : 'pipe', at, along, radius: grip.userData.radius, wrist: knob ? wrist.knob : wrist.grip };
  }

  function moveStick({ object, rest, home, length, pulled }, metres) {
    if (pulled) object.position.copy(home).addScaledVector(FORWARD, -metres);
    else object.quaternion.copy(turned.setFromAxisAngle(RIGHTWARD, -metres / length)).multiply(rest);
  }

  function useSticks(car, input, dt) {
    const { cockpit: tuning } = data;
    rightHand.update(car, input.handbrake, tuning, dt);
    model.steering.rightBusy = rightHand.tool !== 'wheel' || rightHand.arrived < 1;
    if (!cockpit) return;
    moveStick(cockpit.lever, tuning.lever.travel * rightHand.lever);
    moveStick(cockpit.handbrake, tuning.handbrake.travel * rightHand.pull);
  }

  function moveHands(car, input, dt) {
    const { cockpit: tuning } = data;
    const { efe, left, right, elbows } = driver;
    useSticks(car, input, dt);
    if (rightHand.tool !== tool) {
      tool = rightHand.tool;
      right.leave();
    }
    // Lower arms follow the hands, and the hands turn with the lower arms.
    const { steering } = model;
    const { hands } = steering;
    for (const [side, hand] of [['left', left], ['right', right]]) {
      if (moves[side] !== hands[side].moves && !(side === 'right' && steering.rightBusy)) hand.leave();
      moves[side] = hands[side].moves;
    }
    // Between two holds a hand passes in front of the wheel.
    clear.set(0, 0, -tuning.wheel.clear).applyQuaternion(cockpit.wheel.rest);
    const rightArrived = steering.rightBusy ? rightHand.arrived : hands.right.arrived;
    const settling = driver.seated ? 1 : 12;
    for (let i = 0; i < settling; i++) {
      left.hold(onWheelAlone(hands.left), efe.elbow('left', elbows.left), hands.left.arrived, clear);
      right.hold(tool === 'wheel' ? onWheel(-1, hands.right.up) : onStick(cockpit[tool], tuning[tool].wrist), efe.elbow('right', elbows.right), rightArrived, steering.rightBusy ? undefined : clear);
      efe.reach('left', left.wrist);
      efe.reach('right', right.wrist);
      if (!driver.seated) efe.settle();
      efe.update(driver.seated ? dt : 0);
    }
    driver.seated = true;
  }

  // The lamps of the road, as they stand around the car.
  function shine(open) {
    const { light } = data.cockpit;
    const { ambient: outside, moon: night, lamp: street } = world.lights;
    scene.environment = world.scene.environment;
    ambient.color.copy(outside.color);
    ambient.groundColor.copy(outside.groundColor);
    ambient.intensity = outside.intensity * light.ambient;
    moon.color.copy(night.color);
    moon.intensity = night.intensity * light.moon;
    moon.position.copy(night.position).transformDirection(toCar);
    lamp.color.copy(street.color);
    lamp.position.copy(street.position).applyMatrix4(toCar);
    // The roof keeps out what shines from above.
    const height = point.copy(lamp.position).sub(cockpit.wheel.object.position).normalize().y;
    const shade = open ? 0 : smooth(clamp((height - light.roofShadeFrom) / (light.roofShadeTo - light.roofShadeFrom), 0, 1));
    lamp.intensity = street.intensity * light.lamp * (1 - shade);
    dash.color.set(light.dash);
    dash.intensity = light.dashStrength;
    dash.position.copy(cockpit.wheel.object.position).add(point.set(0, 0.06, 0.05));
    glow.copy(world.scene.fog.color).multiplyScalar(data.cockpit.rain.brightness).add(street.color.clone().multiplyScalar(street.intensity * LAMP_IN_DROPS));
  }

  // What hangs from the mirror stays behind in the corners.
  function swingCharm(car, dt) {
    const { frequency, damping, most } = data.cockpit.charm;
    const pull = (acceleration) => clamp(Math.atan(acceleration / GRAVITY), -radians(most), radians(most));
    swing.side.step(pull(car.turnRate * car.speed), frequency, damping, dt);
    swing.ahead.step(pull(car.acceleration), frequency, damping, dt);
    cockpit.charm?.rotation.set(swing.ahead.value, 0, -swing.side.value);
  }

  // The cockpit stands in the scene of the driver, or in the car for those who look in
  // through its windows. Cars with a `driver` in vehicles.json have seats of their own.
  let outside;
  function place(out) {
    if (!cockpit) return;
    const shown = out && cockpit.name === vehicle.name && !data.vehicles[vehicle.name].driver;
    for (const part of cockpit.onlyInside) part.visible = !shown;
    if (shown) for (const part of cockpit.panes) part.visible = false;
    const next = shown ? cockpit : undefined;
    if (outside === next && cockpit.model.parent) return;
    outside = next;
    model.setSeats(outside?.model);
    if (!shown) scene.add(cockpit.model);
    cockpit.model.traverse((object) => (object.receiveShadow = shown));
  }
  const heldAt = (name, side) => onWheel(side, model.steering.seenAt(model.steering.hands[name])).at;
  const turnWheel = () => cockpit.wheel.object.quaternion.copy(cockpit.wheel.rest).multiply(turned.setFromAxisAngle(FORWARD, -model.steering.angle));

  return {
    scene,
    // Shows the cockpit through the windows of the car. True while it is there.
    showOutside() {
      const { ready } = this;
      place(ready);
      if (!outside) return false;
      paint();
      if (cockpit.roof) cockpit.roof.visible = true;
      turnWheel();
      return true;
    },
    // For those who look in from outside. Returns what the right hand does.
    useSticks(car, input, dt) {
      useSticks(car, input, dt);
      return rightHand;
    },
    // Where a driver `eyeHeight` tall sits, the two places on the wheel he holds and the sticks.
    seat(eyeHeight) {
      const { driver: seat, ...tools } = data.cockpit;
      const [x, y, z] = data.interiors[cockpit.name].eyes;
      return { at: [x, y - eyeHeight + seat.up, z + seat.forward], left: heldAt('left', 1), right: heldAt('right', -1), lever: onStick(cockpit.lever, tools.lever.wrist).at, handbrake: onStick(cockpit.handbrake, tools.handbrake.wrist).at };
    },
    // False until the cockpit of this vehicle is there. It comes by itself after the first `load`.
    get ready() {
      if (cockpit?.name === vehicle.name && !coming) return true;
      if (started && !coming) load().catch(console.error);
      return false;
    },
    // Whether anything keeps the rain out.
    get open() {
      const { driver: outside } = data.vehicles[vehicle.name];
      return Boolean(outside?.openRoofs.includes(model.worn.roof));
    },
    load,
    update(car, input, weather, dt) {
      const { driver: seat } = data.cockpit;
      const { efe } = driver;
      place(false);
      const { open } = this;
      model.body.updateWorldMatrix(true, false);
      toCar.copy(model.body.matrixWorld).invert();
      paint();
      showMirrors();
      if (cockpit.roof) cockpit.roof.visible = !open;
      turnWheel();
      cockpit.dials.update(car, car.boosting ? 1 : input.throttle, dt);

      const [x, y, z] = data.interiors[cockpit.name].eyes;
      efe.setPose(seat.pose);
      efe.root.position.set(x, y - efe.eyeHeight + seat.up, z + seat.forward);
      efe.root.updateMatrixWorld();
      moveHands(car, input, dt);
      swingCharm(car, dt);
      shine(open);
      cockpit.glass.update(weather.rain, car.speed, glow, open, dt);
    },
    // Draws the cockpit in front of the finished road, seen through the same eyes.
    render(eyes, road) {
      eyes.updateMatrixWorld();
      camera.matrixWorld.multiplyMatrices(toCar, eyes.matrixWorld);
      camera.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
      camera.fov = eyes.fov;
      camera.aspect = eyes.aspect;
      camera.updateProjectionMatrix();
      scene.add(road);
      renderer.render(scene, camera);
    },
  };
}
