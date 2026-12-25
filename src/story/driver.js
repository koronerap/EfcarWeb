// Efe at the wheel of a car without a roof. Elsewhere the windows hide the
// driver. Where he sits is in vehicles.json, next to the car it is made for.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { ease, radians } from '../game/math.js';
import { vehicle } from '../game/vehicles.js';
import { createCharacter } from './character.js';

const WHEEL_TURN = 1.1; // Radians the hands go with the steering wheel, down on the side of the corner.
const TURN_RATE = 9;

export function createDriver(model) {
  const holder = new THREE.Group(); // Leans with the car.
  const point = new THREE.Vector3();
  let character;
  let loading;
  let turned = 0;
  holder.visible = false;
  model.body.add(holder);

  return {
    update(car, input, shown, dt) {
      const place = data.vehicles[vehicle.name].driver;
      const open = shown && place?.openRoofs.includes(model.worn.roof);
      holder.visible = Boolean(open && character);
      if (!open) return;
      loading ??= createCharacter('efe').then(
        (efe) => {
          holder.add(efe.root);
          efe.setPose('sit');
          character = efe;
        },
        (error) => console.error(error), // The car drives without him as well.
      );
      if (!character) return;
      const { seat, scale, wheel, reach, tilt } = place;
      holder.position.set(...seat);
      holder.scale.setScalar(scale);
      turned = ease(turned, -model.steering * WHEEL_TURN, TURN_RATE, dt);
      character.setExpression(car.looseness > 0.5 ? 'happy' : 'neutral');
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
