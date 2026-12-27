// Plays the story scenes described in story.json inside the game's own world.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { ground, settle, stand } from '../game/footing.js';
import { clamp, ease, mix, radians } from '../game/math.js';
import { t } from '../i18n.js';
import { vehicle } from '../game/vehicles.js';
import { createWipers } from '../cabin/wipers.js';
import { createCat } from './cat.js';
import { createChart } from './chart.js';
import { createCharacter } from './character.js';
import { createKlodFace } from './klod-face.js';
import { createLights } from './lights.js';
import { createSignText } from '../sign-text.js';
import { createPhoneProp } from './phone-prop.js';
import { bonnetSpot } from './loose-part.js';
import { callerIn, chapterOfScene } from './mission.js';
import { loadPlace, setCarPaint, streetHeight } from './place.js';
import { createServerRoom } from './server-room.js';

const HIDDEN_LAYER = 1;
const KLOD = 'klod'; // Speaks from a screen, or on the phone where the screen is not.
const READING_SPEED = 15; // Letters spoken in a second.
const smooth = (x) => THREE.MathUtils.smoothstep(x, 0, 1);
const idle = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const BESIDE_HEAD = ['ear', 'mouth']; // Points that move with the own head.
const nameKey = (who) => `name${who[0].toUpperCase()}${who.slice(1)}`;
// Somebody in other clothes keeps the name and the voice.
const personOf = (who) => data.characters.cast[who]?.as ?? who;
const SEEN_AT_WHEEL = ['crossing', 'shop', 'tower', 'flat', 'flatDoor', 'home', 'garage', 'lookout']; // Places that show the car from outside with Efe in it.
const ON_THE_STREET = ['crossing', 'shop', 'tower', 'flat', 'flatDoor', 'home', 'garage', 'lookout', 'oilShop']; // Places where people walk on the ground of the town.

export function createCutscene({ scene, world, ui, sounds, music, model: ownCar, roofLoad, car, calm, getPaint }) {
  const carModel = ownCar.root;
  const camera = new THREE.PerspectiveCamera(40, 1, data.story.camera.near, 1200);
  const focus = new THREE.Vector3();
  const root = new THREE.Group();
  const locations = Object.fromEntries(Object.keys(data.story.places).map((name) => [name, new THREE.Group()]));
  root.add(...Object.values(locations));
  const weatherOut = { mood: 0 };
  let sunk = 0; // How far the flowers hang down, from 0 to 1.
  const loading = {}; // Models and people by name, kept for the next scene.
  const parts = { cast: {}, props: {} };
  let playing; // The running scene.

  // Loads a place with everything in it. The way to a place without models is short.
  async function build(name) {
    const { models, at, town, spot, slope = 0 } = data.story.places[name];
    const group = locations[name];
    const loaded = await Promise.all(models.map(loadPlace));
    if (loaded.length) group.add(...loaded);
    for (const model of loaded) model.rotation.x = radians(slope); // Lies on a pavement that falls away.
    if (at) group.position.set(...at);
    if (spot) {
      // In front of a building of the town, which looks to +z.
      const [x, z, degrees] = spot.split(' ').map(Number);
      group.userData.spot = { x, z };
      group.rotation.y = radians(degrees);
    }
    if (town) {
      // The sea and the quay are those of the town around it.
      const landmark = data.map.landmarks[town];
      for (const part of landmark.without) group.getObjectByName(part)?.removeFromParent();
      const [x, y, z, degrees] = landmark.at.split(' ').map(Number);
      group.position.y = y;
      // Its height is that of the ground in front of the door.
      const ahead = data.story.forecourt;
      group.userData.stands = { y, door: [x + Math.sin(radians(degrees)) * ahead, z + Math.cos(radians(degrees)) * ahead] };
    }
    if (name === 'cafe') parts.chart = createChart(group.getObjectByName('pages'));
    if (name === 'interior') {
      const size = () => loaded[0].scale.setScalar(data.story.interior.scale);
      size();
      onDataChange('story', size);
      parts.wipers = createWipers(group);
    }
    if (name === 'hospital') {
      // Whoever lies on the stretcher or pushes it goes with it.
      parts.stretcher = new THREE.Group();
      parts.stretcher.add(loaded[1]);
      group.add(parts.stretcher);
      const sign = group.getObjectByName('sign');
      sign.add(createSignText('signEmergency', new THREE.Box3().setFromBufferAttribute(sign.geometry.attributes.position)));
      parts.doors = ['doorLeft', 'doorRight'].map((part) => group.getObjectByName(part));
    }
    if (name === 'serverRoom') parts.servers = createServerRoom(group);
    if (name === 'office') {
      parts.lift = ['liftNear', 'liftFar'].map((part) => group.getObjectByName(part));
      parts.liftClosed = parts.lift.map((half) => half.position.z);
      parts.chair = group.getObjectByName('bossChair');
    }
  }

  // Only the places and people of one scene. The rest arrives with its own scene.
  function load(name) {
    const shots = Object.values(data.story.scenes[name].shots);
    const once = (key, start) => (loading[key] ??= start().catch((error) => {
      delete loading[key]; // The next try loads it again.
      throw error;
    }));
    if (!parts.lights) {
      parts.lights = createLights(scene);
      parts.lights.remove();
    }
    return Promise.all([
      ...new Set(shots.map((shot) => shot.location).filter(Boolean)),
    ].map((place) => once(place, () => build(place))).concat(
      [...new Set(shots.flatMap((shot) => Object.keys(shot.actors ?? {})))].map((who) => once(who, async () => (parts.cast[who] = await createCharacter(who)))),
      [...new Set(shots.flatMap((shot) => Object.keys(shot.props ?? {})))].map((prop) => once(prop, async () => (parts.props[prop] = await loadPlace(prop)))),
      shots.some(({ line }) => line?.who === KLOD) ? once('klodFace', async () => {
        parts.props[KLOD] = await once(KLOD, () => loadPlace(KLOD));
        parts.face = createKlodFace(parts.props[KLOD]);
      }) : [],
      shots.some((shot) => shot.load) ? once('roofLoad', roofLoad.prepare) : [],
      shots.some(({ cat }) => cat) ? once('catMoves', async () => (parts.cat = createCat(parts.props.cat = await once('cat', () => loadPlace('cat'))))) : [],
      once('bouquet', async () => (parts.flowers = await loadPlace('bouquet'))),
      once('phone', async () => (parts.phone = createPhoneProp(await loadPlace('phone')))),
    ));
  }

  // Only the shapes disappear. The lamps stay on, since a changed number of
  // lights makes the graphics card prepare every material again.
  function showCar(shown) {
    carModel.traverse((object) => object.isMesh && object.layers.set(shown ? 0 : HIDDEN_LAYER));
  }

  const point = new THREE.Vector3();
  const gripPoint = new THREE.Vector3();
  const carState = { ...car };

  // The deck is one step above the pavement, and the road one step below it.
  const floorAt = (z) => (locations.cafe.visible ? 0.15 * THREE.MathUtils.smoothstep(3.45 - z, 0, 0.5) - (locations.cafe.userData.stands?.y ?? 0) * THREE.MathUtils.smoothstep(z, 4.2, 4.5) : 0);

  // The place where the car waits at a goal of the story: ahead is z, left is x.
  function goalSpot() {
    const [x, z, degrees] = data.missions.goals[playing.scene.goal].at.split(' ').map(Number);
    return { x, z, heading: radians(degrees) };
  }

  const streetAt = (x, z) => streetHeight(locations[playing.location], data.story.places[playing.location], x, z);

  function pointFor(name, own) {
    const { points, held } = data.story;
    // The hand of somebody, such as "tolga left".
    const [who, side] = name.split(' ');
    if (side) return parts.cast[who].hand(side).getWorldPosition(point);
    const character = parts.cast[name];
    if (character) return character.headPosition(point);
    if (name === 'camera') return point.copy(camera.position);
    if (name === 'page') return parts.chart.grip(point);
    if (own && BESIDE_HEAD.includes(name)) return own.root.localToWorld(own.headPoint(point, held[name]));
    if (own && held[name]) return own.root.localToWorld(point.set(...held[name]));
    if (parts.props[name]) return parts.props[name].getWorldPosition(point);
    if (name === 'flowers') return parts.flowers.getWorldPosition(point);
    if (name === 'phone') return parts.phone.model.getWorldPosition(point);
    const at = points[playing.location]?.[name];
    if (at) return locations[playing.location].localToWorld(point.set(...at));
    return locations[playing.location].getObjectByName(name)?.getWorldPosition(point);
  }

  // Everything a shot does not mention stays as the shots before it left it.
  function enter(index) {
    const { state, shots } = playing;
    const shot = shots[index];
    const { camera: before, music: heard } = state;
    playing.index = index;
    playing.time = 0;
    playing.said = playing.cued = false;
    Object.assign(state, { ...shot, actors: { ...state.actors, ...shot.actors } });
    if (shot.location) playing.arrivedAt = index;
    playing.location = state.location;
    for (const name of Object.keys(shot.actors ?? {})) playing.movedAt[name] = index;
    if (shot.car) playing.carShot = index;
    if (shot.falls) playing.fallShot = index;
    if (shot.stretcher) playing.stretcherShot = index;
    ui.subtitle.hidden = true;
    for (const character of Object.values(parts.cast)) character.setTalking(false);
    parts.face?.setTalking(false);
    // On a cut everybody is already in the new pose. When the camera moves on
    // from where it was, or the shot asks for it, they change in front of it.
    const goesOn = before && shot.camera.from.every((value, i) => value === before.to[i]);
    playing.settle = !goesOn && !shot.easeIn;
    // The song kept arriving while it was silent. Continue with what plays now.
    if (heard?.volume === 0 && state.music.volume > 0) music.catchUp();
  }

  function placeCar(shotTime, dt) {
    // A scene in a room leaves the car where it is.
    if (playing.scene.goal) return driveAtGoal(shotTime);
    if (!playing.scene.parked) return Object.assign(carState, { ...car, speed: 0 });
    const [x, z, heading] = playing.scene.parked;
    const angle = radians(heading);
    let at = { x, z, speed: 0 };
    if (playing.carShot === playing.index && playing.state.car) {
      const { from, to, seconds } = playing.state.car;
      const progress = clamp(shotTime / seconds, 0, 1);
      // Rolls in at an even speed, then brakes softly.
      const eased = 1 - (1 - progress) ** 2;
      at = { x: mix(from[0], to[0], eased), z: mix(from[1], to[1], eased), speed: ((2 * (1 - progress)) / seconds) * Math.hypot(to[0] - from[0], to[1] - from[1]) };
    }
    Object.assign(carState, { x: at.x, z: at.z, speed: at.speed, heading: angle, travel: angle, acceleration: at.speed > 0.1 ? -4 : 0, looseness: 0, turnRate: 0, steer: 0, boosting: false, impact: 0, shiftLeft: 0, gear: 0 });
    followCar();
  }

  // `car` in a shot gives metres before the stop line. It brakes on its way there and
  // speeds up on its way from there.
  function driveAtGoal(shotTime) {
    const spot = goalSpot();
    let [ahead, speed, acceleration] = [0, 0, 0];
    if (playing.carShot === playing.index && playing.state.car) {
      const { from, to, seconds } = playing.state.car;
      const progress = clamp(shotTime / seconds, 0, 1);
      const leaves = from === 0;
      ahead = mix(from, to, leaves ? progress ** 2 : 1 - (1 - progress) ** 2);
      speed = ((2 * (leaves ? progress : 1 - progress)) / seconds) * (to - from);
      if (progress < 1) acceleration = leaves ? 6 : -4;
    }
    // Long and short cars stop with their bumper at the same place.
    ahead += data.story.bumper - vehicle.body.halfLength;
    const { heading } = spot;
    Object.assign(carState, { x: spot.x + Math.sin(heading) * ahead, z: spot.z + Math.cos(heading) * ahead, speed, heading, travel: heading, acceleration, looseness: 0, turnRate: 0, steer: 0, boosting: false, impact: 0, shiftLeft: 0, gear: speed > 0 && acceleration > 0 ? 1 : 0 });
    followCar();
  }

  function followCar() {
    settle(carState, vehicle.body);
    stand(locations.interior, carState);
  }

  // The stretcher rolls through the corridor and the doors swing open for it.
  function placeStretcher(time) {
    const { stretcher: move, doors } = playing.state;
    if (playing.location !== 'hospital') return 0;
    const progress = playing.stretcherShot === playing.index ? clamp(time / playing.shots[playing.index].seconds, 0, 1) : 1;
    parts.stretcher.position.set(mix(move.from[0], move.to[0], progress), 0, mix(move.from[1], move.to[1], progress));
    parts.stretcher.rotation.y = radians(move.heading);
    const open = smooth(clamp((progress - doors[0]) / (doors[1] - doors[0]), 0, 1)) * radians(data.story.doorDegrees);
    parts.doors.forEach((door, i) => (door.rotation.y = i ? open : -open));
    return progress < 1 ? Math.hypot(move.to[0] - move.from[0], move.to[1] - move.from[1]) / playing.shots[playing.index].seconds : 0;
  }

  // The lift, the chair of the manager and the face on the screen.
  function moveOffice(time, dt) {
    const { state, shots, index } = playing;
    parts.face?.setMood(state.mind ?? 'calm');
    parts.face?.update(playing.settle ? 1 : dt);
    if (parts.face) parts.props[KLOD].getObjectByName('badge').visible = Boolean(state.badge);
    if (playing.location !== 'office') return;
    const progress = clamp(time / shots[index].seconds, 0, 1);
    // `lift` tells when the doors begin to open and when they are, as shares of its shot.
    const [from, to] = shots[index].lift ?? [];
    const open = shots[index].lift ? smooth(clamp((progress - from) / (to - from), 0, 1)) * data.story.liftOpens : 0;
    parts.lift.forEach((half, i) => (half.position.z = parts.liftClosed[i] + (i ? -open : open)));
    const [first, last] = shots[index].chair ?? [0, 0];
    parts.chair.rotation.y = radians(mix(first, last, progress));
  }

  // The cat after it was put in its place, and the servers around it.
  function moveCat(time, dt) {
    const { cat, servers = 0 } = playing.state;
    if (parts.servers) parts.servers.update(servers, playing.settle, dt);
    if (!cat || !parts.props.cat?.visible) return;
    const { wakes } = playing.shots[playing.index].cat ?? {};
    parts.cat.show({ ...cat, wakes }, time, cat.look && pointFor(cat.look), playing.settle ? 1 : dt);
  }

  // Back and forth over the glass, with a sound at each end. They are heard best
  // when nothing else is.
  function moveWipers(dt) {
    if (!playing.state.wipers) return;
    const { seconds } = data.story.wipers;
    const before = Math.floor((playing.wiped / seconds) * 2);
    playing.wiped += dt;
    parts.wipers.show(playing.wiped);
    if (playing.location === 'interior' && Math.floor((playing.wiped / seconds) * 2) > before) sounds.cue('wiper', 1 - playing.state.music.volume * 0.7);
  }

  // What is tied on the roof is gone from where it stood. `load` names the things from
  // the flat, or is "kept" for what came through the event. The plant goes with them.
  function placeLoad() {
    const { load: wanted } = playing.state;
    const things = wanted === 'kept' ? (roofLoad.kept ?? data.load.order) : wanted;
    const state = things?.join() ?? 'none';
    if (state === playing.tied) return;
    playing.tied = state;
    if (things) roofLoad.show(things).catch(console.error);
    else roofLoad.hide();
    for (const [name, parts] of Object.entries(data.story.flatParts)) {
      for (const part of parts) {
        const object = locations.flat.getObjectByName(part);
        if (object) object.visible = !things || !(name === 'plant' || things.includes(name));
      }
    }
  }

  function placeActors(dt, rolling) {
    const { state, time, index, shots } = playing;
    for (const [name, character] of Object.entries(parts.cast)) {
      const actor = state.actors[name];
      // Whoever is not named after the story moves to a new place stays behind.
      character.root.visible = Boolean(actor) && playing.movedAt[name] >= playing.arrivedAt;
      if (!character.root.visible) continue;
      const parent = actor.rides === 'chair' ? parts.chair : actor.rides ? parts.stretcher : locations[playing.location];
      if (character.root.parent !== parent) parent.add(character.root);
      const [x, z, heading] = actor.at;
      const [toX, toZ] = actor.to;
      const { seconds } = shots[playing.movedAt[name]];
      const progress = playing.movedAt[name] === index ? clamp(time / seconds, 0, 1) : 1;
      const far = Math.hypot(toX - x, toZ - z);
      // Short walks end before the shot does.
      const pace = far > 0 && far < 1.2 ? clamp(progress * 1.6, 0, 1) : progress;
      const eased = far < 1.2 ? 1 - (1 - pace) ** 2 : pace;
      const speed = far > 0 && pace < 1 ? (far / seconds) * (far < 1.2 ? 3.2 * (1 - pace) : 1) : 0;
      const at = [mix(x, toX, eased), mix(z, toZ, eased)];
      character.root.position.set(at[0], actor.lift + (playing.location === 'cafe' ? floorAt(at[1]) : ON_THE_STREET.includes(playing.location) ? streetAt(...at) : 0), at[1]);
      character.root.rotation.y = radians(heading);
      character.root.updateWorldMatrix(true, false);
      character.setWalking(actor.rides === 'pushing' ? rolling : speed);
      character.setPose(actor.pose);
      character.setTapping(Boolean(actor.taps));
      character.wear(actor.wears);
      character.setExpression(actor.expression);
    }
    carryProps();
    // Looks and hands need everybody in place.
    for (const [name, character] of Object.entries(parts.cast)) {
      if (!character.root.visible) continue;
      const actor = state.actors[name];
      character.lookAt(actor.look ? pointFor(actor.look)?.clone() : null);
      for (const side of ['left', 'right']) character.reach(side, actor[`${side}Hand`] ? pointFor(actor[`${side}Hand`], character) : null);
      if (playing.settle) character.settle();
      character.update(dt);
    }
    placeFlowers(playing.settle ? Infinity : dt);
    placePhone();
    placeProps();
    moveCat(time, dt);
    playing.settle = false;
  }

  function placeFlowers(dt) {
    const { flowers, cast } = parts;
    const holder = cast[playing.state.flowers];
    flowers.visible = Boolean(holder?.root.visible || (playing.location === 'interior' && playing.state.flowers));
    if (!flowers.visible) return;
    if (!holder) {
      parts.seat ??= locations.interior.getObjectByName('seatedFlowers');
      if (flowers.parent !== parts.seat) parts.seat.add(flowers);
      flowers.position.set(0, 0, 0);
      flowers.rotation.set(radians(-14), 0.5, 0);
      flowers.scale.setScalar(1 / 1.05);
      return;
    }
    if (flowers.parent !== holder.root.parent) holder.root.parent.add(flowers);
    const hand = holder.hand('right');
    hand.updateWorldMatrix(true, false);
    // The middle of the closed hand, a little beyond the wrist.
    flowers.parent.worldToLocal(hand.localToWorld(gripPoint.set(0, 0.062, 0)));
    flowers.position.copy(gripPoint);
    const [nod, turn, tilt] = data.story.held.tilt.map(radians);
    const { hangs, hangDegrees } = data.story.held;
    sunk = ease(sunk, playing.state.actors[playing.state.flowers].pose === hangs ? 1 : 0, data.characters.motion.poseRate, dt);
    flowers.rotation.set(nod + sunk * radians(hangDegrees), holder.root.rotation.y + turn, tilt, 'YXZ');
    flowers.scale.setScalar(1);
  }

  // What somebody pushes or carries with both hands goes with the body, such as
  // "tolga both", so that the hands can reach for it.
  function carryProps() {
    for (const [name, prop] of Object.entries(parts.props)) {
      const [who, side] = (playing.state.props?.[name] ?? '').split(' ');
      const holder = parts.cast[who];
      if (side !== 'both' || !holder?.root.visible) continue;
      const { root: body } = holder;
      if (prop.parent !== body.parent) body.parent.add(prop);
      const { carried } = data.story.held.props[name];
      prop.position.set(...carried).applyQuaternion(body.quaternion).multiplyScalar(body.scale.x).add(body.position);
      prop.rotation.set(0, body.rotation.y, 0);
      prop.updateWorldMatrix(true, true);
    }
  }

  // Flat things lie on the road the way it rises there.
  function layOnGround(prop) {
    const { x, z } = prop.position;
    prop.position.y += streetAt(x, z);
    const slope = (dx, dz) => (streetAt(x + dx, z + dz) - streetAt(x - dx, z - dz)) / 2;
    prop.rotation.set(-Math.atan(slope(0, 1)), 0, Math.atan(slope(1, 0)), 'YXZ');
  }

  // Tips over an edge and turns on its way to the floor, where it stays.
  function fall(prop) {
    const { to, turn, after, seconds } = playing.state.falls;
    const progress = playing.fallShot === playing.index ? clamp((playing.time - after) / seconds, 0, 1) : 1;
    const { x, y, z } = prop.position;
    const off = 1 - (1 - progress) ** 1.6; // It is over the edge before it drops far.
    prop.position.set(mix(x, to[0], off), mix(y, to[1], progress ** 2), mix(z, to[2], off));
    prop.rotation.x += radians(turn[0]) * progress;
    prop.rotation.y += radians(turn[1]) * progress;
    prop.rotation.z += radians(turn[2]) * progress;
  }

  // In somebody's hand, such as "tolga left", on the bonnet, at a point of the place or
  // of another prop, such as "cart cartTop".
  function placeProps() {
    for (const [name, prop] of Object.entries(parts.props)) {
      const [who, side] = (playing.state.props?.[name] ?? '').split(' ');
      const holder = parts.cast[who];
      const onCar = who === 'bonnet' && playing.location !== 'interior';
      const under = parts.props[who];
      const lying = data.story.points[playing.location]?.[who] ?? (who && !holder && !under && locations[playing.location].getObjectByName(who)?.position.toArray());
      prop.visible = onCar || Boolean(lying || under || holder?.root.visible);
      if (!prop.visible || side === 'both') continue;
      if (under) {
        if (prop.parent !== under) under.add(prop);
        prop.position.copy(under.getObjectByName(side).position);
        prop.rotation.set(0, 0, 0);
        continue;
      }
      if (onCar) {
        const { x, y, z, lean } = (playing.bonnet ??= bonnetSpot(ownCar));
        if (prop.parent !== ownCar.body) ownCar.body.add(prop);
        prop.position.set(x, y, z);
        prop.rotation.set(lean, 0.25, 0);
        prop.scale.setScalar(1);
        continue;
      }
      if (lying) {
        if (prop.parent !== locations[playing.location]) locations[playing.location].add(prop);
        const { lies, above = 0, ground: follows } = data.story.held.props[name];
        prop.position.set(...lying).y += above;
        const [nod, turn, tilt] = lies;
        prop.rotation.set(radians(nod), radians(turn + (data.story.places[playing.location].turns?.[name] ?? 0)), radians(tilt), 'YXZ');
        if (follows) layOnGround(prop);
        if (playing.state.falls?.prop === name) fall(prop);
        continue;
      }
      const parent = holder.root.parent;
      if (prop.parent !== parent) parent.add(prop);
      const { shift, turn } = data.story.held.props[name];
      const hand = holder.hand(side);
      hand.updateWorldMatrix(true, false);
      prop.position.copy(parent.worldToLocal(hand.localToWorld(gripPoint.set(0, 0.062, 0))));
      prop.position.add(gripPoint.set(...shift).applyQuaternion(holder.root.quaternion));
      const [nod, yaw, tilt] = turn.map(radians);
      prop.rotation.set(nod, holder.root.rotation.y + yaw, tilt, 'YXZ');
    }
  }

  // In its holder on the dashboard, or in the hand of whoever reads it.
  function placePhone() {
    const { model } = parts.phone;
    const { phone, phoneHand } = playing.state;
    const holder = parts.cast[phone];
    model.visible = Boolean(phone) && (holder ? holder.root.visible : playing.location === 'interior');
    if (!model.visible) return;
    parts.phone.setCaller(playing.state.phoneFrom ?? playing.caller);
    parts.phone.showText(t(playing.state.phoneText));
    if (!holder) {
      const seat = locations.interior.getObjectByName(phone);
      if (model.parent !== seat) seat.add(model);
      model.position.set(0, 0, 0);
      model.rotation.set(0, 0, 0);
      return;
    }
    if (model.parent !== holder.root.parent) holder.root.parent.add(model);
    const hand = holder.hand(phoneHand);
    hand.updateWorldMatrix(true, false);
    const side = phoneHand === 'left' ? 1 : -1;
    const [inward, up, ahead] = data.story.held.phoneShift;
    const [nod, turn, tilt] = data.story.held.phoneTurn.map(radians);
    model.position.copy(model.parent.worldToLocal(hand.localToWorld(gripPoint.set(0, 0.062, 0))));
    model.position.add(gripPoint.set(-side * inward, up, ahead).applyQuaternion(holder.root.quaternion));
    model.rotation.set(nod, holder.root.rotation.y + side * turn, side * tilt, 'YXZ');
  }

  function placeCamera(time) {
    const { state, shots, index } = playing;
    const { camera: move } = state;
    const start = shots.slice(0, index + 1).findLastIndex((shot) => shot.camera);
    const passed = shots.slice(start, index).reduce((sum, shot) => sum + shot.seconds, 0) + time;
    const amount = smooth(clamp(passed / shots[start].seconds, 0, 1));
    const location = locations[playing.location];
    const between = (from, to) => point.set(...from.map((value, i) => mix(value, to[i], amount)));
    location.updateWorldMatrix(true, false);
    camera.position.copy(location.localToWorld(between(move.from, move.to)));
    const { sway, swaySeconds } = data.story.camera;
    const beat = (playing.total / swaySeconds) * Math.PI * 2;
    if (!calm) camera.position.add(gripPoint.set(Math.sin(beat), Math.sin(beat * 1.37 + 1), Math.sin(beat * 0.71 + 2)).multiplyScalar(sway));
    camera.lookAt(focus.copy(location.localToWorld(between(move.lookFrom, move.lookTo))));
    // Tall windows keep the framing by widening the view.
    const base = mix(move.fov, move.fovTo, amount);
    const narrow = Math.max(1, 1.5 / camera.aspect);
    camera.fov = (Math.atan(Math.tan(radians(base) / 2) * narrow) * 360) / Math.PI;
    camera.updateProjectionMatrix();
  }

  function speak(time) {
    const { line, cue } = playing.shots[playing.index];
    if (cue && !playing.cued && time >= cue.after) {
      playing.cued = true;
      sounds.cue(cue.name);
    }
    if (!line) return;
    if (!playing.said && time >= line.after) {
      playing.said = true;
      const [carShare, music, derya] = playing.scene.chart ?? [];
      const text = t(line.text, { car: carShare, music, derya });
      playing.talkUntil = line.after + text.length / READING_SPEED;
      ui.speaker.textContent = t(line.name ?? nameKey(personOf(line.who)));
      ui.words.textContent = text;
      ui.subtitle.hidden = false;
      if (line.written) return; // Nobody says it aloud.
      if (line.who === KLOD) return parts.face.setTalking(true, (strength) => sounds.speak(KLOD, strength, parts.props[KLOD].visible ? 0 : 1));
      parts.cast[line.who].setTalking(true, (strength) => sounds.speak(personOf(line.who), strength));
    } else if (playing.said && time > playing.talkUntil) {
      (line.who === KLOD ? parts.face : parts.cast[line.who])?.setTalking(false);
    }
  }

  function finish() {
    const { onEnd } = playing;
    playing = undefined;
    ownCar.dimHeadlights(1);
    for (const prop of Object.values(parts.props)) root.add(prop); // Off the car.
    roofLoad.hide();
    ui.cutscene.hidden = true;
    ui.subtitle.hidden = true;
    parts.lights.remove();
    scene.remove(root);
    showCar(true);
    onEnd();
  }

  return {
    camera,
    focus, // What the camera looks at.
    // The place of the town that a scene shows with its own model.
    placeOf: (name) => Object.values(data.story.scenes[name].shots).map(({ location }) => data.story.places[location]?.town).find(Boolean) ?? 'none',
    car: carState,
    input: idle,
    weather: weatherOut,
    get playing() {
      return Boolean(playing);
    },
    // A car without a roof needs somebody at the wheel.
    get driverSeen() {
      // Not while he stands beside it.
      return SEEN_AT_WHEEL.includes(playing.location) && !(playing.movedAt.efe >= playing.arrivedAt);
    },
    get shot() {
      return playing?.names[playing.index];
    },
    get music() {
      return playing.music;
    },
    get engineOn() {
      return playing.state.engine;
    },
    // How loud the servers are.
    get hum() {
      return playing.location === 'serverRoom' ? parts.servers.level : (playing.state.servers ?? 0) * data.story.servers.outside;
    },
    // How loud the sea is.
    get seaside() {
      return playing.scene.goal ? 0 : 1;
    },
    // What stands on the car, which its paint must not mirror.
    get nearCar() {
      return Object.values(parts.props).filter((prop) => prop.parent === ownCar.body);
    },
    get rainGap() {
      return data.story.places[playing.location].dry ?? 0;
    },
    load,
    // Draws both places once, so that no shot waits for the graphics card.
    // The caller renders once before start().
    async prepare(picture) {
      setCarPaint(getPaint());
      scene.add(root);
      parts.lights.add();
      for (const location of Object.values(locations)) location.visible = true;
      root.add(...Object.values(parts.cast).map((character) => character.root), parts.phone.model, parts.flowers, ...Object.values(parts.props));
      await picture.compile(scene, camera);
    },
    // `from` starts at a later shot, `repeat` stays on it.
    start(name, { from, repeat = false, onEnd }) {
      const story = data.story.scenes[name];
      const names = Object.keys(story.shots);
      playing = { scene: story, names, shots: Object.values(story.shots), state: { actors: {} }, movedAt: {}, repeat, total: 0, wiped: 0, music: { radio: 1, slow: 0, volume: 0 }, onEnd };
      playing.caller = callerIn(data.missions.chapters[chapterOfScene(data.missions.chapters, name)]);
      if (story.goal) {
        const { x, z, heading } = goalSpot();
        locations.crossing.position.set(x, ground.height(x, z), z);
        locations.crossing.rotation.y = heading;
      }
      const first = Math.max(0, names.indexOf(from));
      for (let i = 0; i < first; i++) enter(i);
      // The page of the shot before, so that this shot can still turn it.
      const page = playing.state.page ?? 0;
      enter(first);
      playing.settle = true;
      weatherOut.mood = playing.state.mood;
      playing.music.slow = playing.state.music.slow;
      if (story.chart) {
        parts.chart.draw(story.chart);
        parts.chart.show(page);
      }
      ui.cutscene.hidden = false;
    },
    // Fades out from here and ends.
    skip() {
      if (playing) playing.endAt ??= playing.total + data.story.camera.fadeSeconds;
    },
    resize: (aspect) => (camera.aspect = aspect),
    update(dt) {
      playing.time += dt;
      playing.total += dt;
      if (playing.time >= playing.shots[playing.index].seconds) {
        if (playing.repeat) enter(playing.index);
        else if (playing.index + 1 < playing.shots.length) enter(playing.index + 1);
      }
      const { state, time, index, shots } = playing;
      const { fadeSeconds } = data.story.camera;
      const inside = playing.location === 'interior';
      for (const [name, location] of Object.entries(locations)) {
        location.visible = name === playing.location;
        const { stands } = location.userData;
        if (stands) location.position.y = stands.y + ground.height(...stands.door);
        const { spot } = location.userData;
        if (spot) location.position.set(spot.x, ground.height(spot.x, spot.z) + (data.story.places[name].raised ?? 0), spot.z);
      }
      showCar(!inside);
      ownCar.dimHeadlights(state.headlights ?? 1);

      placeCar(time, dt);
      if (state.signal) world.holdSignal(goalSpot(), state.signal);
      parts.lights.use(locations[playing.location], shots[index].light ?? playing.scene.light ?? playing.location);
      if (playing.scene.chart) parts.chart.show(state.page, time < 0.25 ? 0 : dt);
      const rolling = placeStretcher(time);
      placeLoad();
      moveOffice(time, dt);
      moveWipers(dt);
      locations[playing.location].updateWorldMatrix(true, true);
      placeActors(dt, rolling);
      placeCamera(time);
      speak(time);

      weatherOut.mood = ease(weatherOut.mood, state.mood, 0.9, dt);
      playing.music.radio = state.music.radio;
      playing.music.volume = state.music.volume;
      playing.music.slow = ease(playing.music.slow, state.music.slow, 1.6, dt);

      const left = index === shots.length - 1 && !playing.repeat ? shots[index].seconds - time : Infinity;
      if (left <= fadeSeconds) playing.endAt ??= playing.total + Math.max(0, left);
      const toEnd = playing.endAt === undefined ? Infinity : playing.endAt - playing.total;
      ui.fade.style.opacity = Math.max(1 - playing.total / fadeSeconds, 1 - toEnd / fadeSeconds, 0).toFixed(3);
      if (toEnd <= 0) finish();
    },
  };
}
