// Efe at the wheel, as seen from outside. In a car with seats of its own vehicles.json
// says where he sits, in the others their cockpit does.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ease, radians } from '../game/math.js';
import { vehicle } from '../game/vehicles.js';
import { createCharacter } from './character.js';

const WHEEL_TURN = 1.1; // Radians the hands go with the steering wheel, down on the side of the corner.
const TURN_RATE = 9;

// Under a low roof people slide down in the seat: by how much, for eyes that high.
export function underRoof(model, [x, y, z], eyeHeight) {
  const { headRoom } = data.cockpit.driver;
  // An open car has nothing above them.
  const roofs = [-0.1, 0, 0.1].map((off) => model.roofOver(x, z + off)).filter(Number.isFinite);
  return roofs.length ? Math.max(0, y + eyeHeight + headRoom - Math.min(...roofs)) : 0;
}

export function createDriver(model, cabin) {
  const holder = new THREE.Group(); // Leans with the car.
  const point = new THREE.Vector3();
  let character;
  let loading;
  let turned = 0;
  holder.visible = false;
  model.body.add(holder);

  return {
    // While the player looks through his eyes.
    leave: () => (holder.visible = false),
    update(car, input, shown, dt) {
      const place = data.vehicles[vehicle.name].driver;
      const seated = cabin.showOutside();
      const seen = shown && Boolean(place || seated);
      holder.visible = Boolean(seen && character);
      if (!seen) return;
      loading ??= createCharacter('efe').then(
        (efe) => {
          holder.add(efe.root);
          efe.setPose('sit');
          character = efe;
        },
        (error) => console.error(error), // The car drives without him as well.
      );
      if (!character) return;
      character.setExpression(car.looseness > 0.5 ? 'happy' : 'neutral');
      if (!place) {
        holder.scale.setScalar(1);
        const { at, left, right } = cabin.seat(character.eyeHeight);
        holder.position.set(at[0], at[1] - underRoof(model, at, character.eyeHeight), at[2]);
        character.reach('left', model.body.localToWorld(left));
        character.reach('right', model.body.localToWorld(right));
        return character.update(dt);
      }
      const { seat, scale, wheel, reach, tilt } = place;
      holder.position.set(...seat);
      holder.scale.setScalar(scale);
      turned = ease(turned, -model.steering * WHEEL_TURN, TURN_RATE, dt);
      for (const [side, start] of [['left', 0], ['right', Math.PI]]) {
        // Around the rim of the wheel, which leans toward the driver.
        const angle = start + turned;
        const up = Math.sin(angle) * reach;
        point.set(wheel[0] + Math.cos(angle) * reach, wheel[1] + up * Math.cos(radians(tilt)), wheel[2] + up * Math.sin(radians(tilt)));
        character.reach(side, model.body.localToWorld(point));
      }
      character.update(dt);
    },
  };
}
