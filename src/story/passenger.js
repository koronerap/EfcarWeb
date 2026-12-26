// Whoever rides along, on the seat beside Efe. The same person is seen through the
// windows from outside and in the driver's view, which is a scene of its own in the
// coordinates of the car body. Who holds and says what is in passengers.json.
import * as THREE from 'three';
import { data, onDataChange } from '../data/index.js';
import { clamp } from '../game/math.js';
import { createSpring } from '../game/spring.js';
import { vehicle } from '../game/vehicles.js';
import { t } from '../i18n.js';
import { createCharacter } from './character.js';
import { createChatter } from './chatter.js';
import { underRoof } from './driver.js';
import { loadPlace } from './place.js';

const GRAVITY = 9.81;

async function loadGuest(name) {
  const { holds } = data.passengers.list[name];
  const [character, prop] = await Promise.all([createCharacter(name), holds && loadPlace(holds.model)]);
  if (prop) {
    prop.name = holds.model;
    const grab = () => character.hold(holds.hand, prop);
    grab();
    onDataChange('characters', grab);
  }
  return { name, character, prop, chatter: createChatter() };
}

export function createPassenger({ model, cabin, sounds, ui }) {
  const holder = new THREE.Group();
  const target = new THREE.Vector3();
  const known = {}; // Everybody who rode along so far, as promises.
  const lean = { side: createSpring(), ahead: createSpring() };
  let wanted;
  let guest;
  let clothes = [];
  let line;
  let lineLeft = 0;
  let idle = 0;
  holder.visible = false;

  const tuning = () => data.passengers.list[guest.name];
  function hush() {
    line = undefined;
    ui.talk.hidden = true;
    guest?.character.setTalking(false);
  }

  // Straight across from the driver, a little apart for some vehicles.
  function sit(inside) {
    const { character } = guest;
    const { seat, vehicles } = data.passengers;
    const own = data.vehicles[vehicle.name].driver;
    const [aside, up, forward] = (vehicles[vehicle.name] ?? [0, 0, 0]).map((extra, axis) => extra + seat[axis]);
    if (own && !inside) {
      holder.scale.setScalar(own.scale);
      return holder.position.set(-own.seat[0] - aside, own.seat[1] + up, own.seat[2] + forward);
    }
    holder.scale.setScalar(1);
    const [x, y, z] = cabin.seat(character.eyeHeight).at;
    const at = [-x - aside, y + up, z + forward];
    return holder.position.set(at[0], at[1] - underRoof(model, at, character.eyeHeight), at[2]);
  }

  // The body stays behind when the car turns or brakes.
  function sway(car, dt) {
    const { frequency, damping, side, ahead } = data.passengers.lean;
    const pull = (acceleration, [back, front], degrees) => clamp((acceleration / GRAVITY) * degrees, back, front);
    lean.side.step(pull(car.turnRate * car.speed, [-side.most, side.most], side.perG), frequency, damping, dt);
    lean.ahead.step(pull(-car.acceleration, [-ahead.back, ahead.most], ahead.perG), frequency, damping, dt);
    guest.character.lean(lean.ahead.value, lean.side.value);
  }

  function look() {
    const { character, prop } = guest;
    const at = line?.look ?? 'road';
    const { watches, aside } = data.passengers;
    if (at === 'food' && prop) prop.getWorldPosition(target);
    else {
      const { eyes } = data.interiors[vehicle.name];
      target.set(...(at === 'driver' ? eyes : at === 'aside' ? aside : watches));
      holder.parent.localToWorld(target);
    }
    character.lookAt(target);
  }

  return {
    // Somebody by name, or nobody, with the extras to be seen on them. Resolves once
    // the seat is taken.
    async invite(name, wears = []) {
      clothes = wears;
      if (guest && guest.name === name) guest.character.wear(clothes);
      if (wanted === name) return known[name];
      wanted = name;
      hush();
      guest?.character.root.removeFromParent();
      guest = undefined;
      if (!name) return undefined;
      known[name] ??= loadGuest(name).catch((error) => {
        delete known[name]; // The next try loads him again.
        wanted = undefined;
        throw error;
      });
      const arrived = await known[name];
      if (wanted !== name) return undefined;
      guest = arrived;
      holder.add(guest.character.root);
      guest.character.wear(clothes);
      guest.character.setPose(tuning().pose);
      guest.character.settle();
      return guest;
    },
    get name() {
      return guest?.name;
    },
    // How far the driver turns toward him, from 0 to 1.
    get glance() {
      return line?.glance ?? 0;
    },
    leave() {
      holder.visible = false;
      if (line) hush();
    },
    hush,
    // A new try at an event.
    begin() {
      guest?.chatter.begin();
    },
    // One step of driving in real seconds: whether he has something to say.
    listen(now, dt) {
      if (!guest) return;
      const { chatter, character } = guest;
      const said = chatter.update(now, tuning().talk, dt);
      lineLeft -= dt;
      if (said) {
        const { lettersPerSecond, staysSeconds } = data.passengers.lines;
        const text = t(said.text);
        line = said;
        idle = 0;
        lineLeft = text.length / lettersPerSecond + staysSeconds;
        ui.talkName.textContent = t(tuning().name);
        ui.talkWords.textContent = text;
        ui.talk.hidden = false;
        character.setTalking(true, (strength) => sounds.speak(tuning().voice, strength));
      } else if (line && lineLeft < data.passengers.lines.staysSeconds) character.setTalking(false);
      if (line && lineLeft <= 0) hush();
      idle += dt;
    },
    update(car, { inside, shown }, dt) {
      const seated = inside || (shown && (Boolean(data.vehicles[vehicle.name].driver) || cabin.showOutside()));
      holder.visible = Boolean(guest && seated);
      if (!holder.visible) return;
      const parent = inside ? cabin.scene : model.body;
      if (holder.parent !== parent) parent.add(holder);
      sit(inside);
      const { character } = guest;
      const { pose, pause } = tuning();
      // Between two sentences he goes on with what he was doing.
      const busy = !line && pause && idle % (pause.every + pause.seconds) > pause.every;
      character.setPose(line?.pose ?? (busy ? pause.pose : pose));
      character.setExpression(line?.face ?? 'neutral');
      sway(car, dt);
      look();
      character.update(dt);
    },
  };
}
