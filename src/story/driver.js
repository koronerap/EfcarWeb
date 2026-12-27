// Efe at the wheel, as seen from outside. In a car with seats of its own vehicles.json
// says where he sits, in the others their cockpit does.
import * as THREE from 'three';
import { data } from '../data/index.js';
import { radians } from '../game/math.js';
import { vehicle } from '../game/vehicles.js';
import { createCharacter } from './character.js';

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
  const right = { tool: 'wheel', at: new THREE.Vector3(), from: new THREE.Vector3() }; // On the car.
  let character;
  let loading;
  holder.visible = false;
  model.body.add(holder);

  // The right hand goes over to the lever and the handbrake, which stand at `places`.
  function reachRight(car, input, places, dt) {
    const { tool, arrived } = cabin.useSticks(car, input, dt);
    if (tool !== right.tool) {
      right.tool = tool;
      right.from.copy(right.at);
    }
    point.set(...places[tool]);
    right.at.lerpVectors(right.from, point, arrived);
    character.reach('right', model.body.localToWorld(point.copy(right.at)));
  }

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
        const { at, left, right: wheel, lever, handbrake } = cabin.seat(character.eyeHeight);
        holder.position.set(at[0], at[1] - underRoof(model, at, character.eyeHeight), at[2]);
        character.reach('left', model.body.localToWorld(left));
        reachRight(car, input, { wheel, lever, handbrake }, dt);
        return character.update(dt);
      }
      const { seat, scale, wheel, reach, tilt, lever, handbrake } = place;
      holder.position.set(...seat);
      holder.scale.setScalar(scale);
      const { steering } = model;
      // Around the rim of the wheel, which leans toward the driver.
      const [left, onRight] = [['left', 0, 1], ['right', Math.PI, -1]].map(([side, start, way]) => {
        const angle = start + way * steering.seenAt(steering.hands[side]);
        const up = Math.sin(angle) * reach;
        return [wheel[0] + Math.cos(angle) * reach, wheel[1] + up * Math.cos(radians(tilt)), wheel[2] + up * Math.sin(radians(tilt))];
      });
      character.reach('left', model.body.localToWorld(point.set(...left)));
      reachRight(car, input, { wheel: onRight, lever, handbrake }, dt);
      character.update(dt);
    },
  };
}
