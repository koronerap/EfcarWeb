// The vehicle on the road now, with the values it drives, sounds and stands by.
import { data, onDataChange } from '../data/index.js';
import { tuneDriving, tuneEngine } from './vehicle-tuning.js';

export const STORY_VEHICLE = 'coupe';
export const vehicle = {};

export function setVehicle(name) {
  const { driving, sound, body } = data.vehicles[name];
  Object.assign(vehicle, { name, body, driving: tuneDriving(data.driving, driving), engine: tuneEngine(data.sounds.engine, sound) });
}
setVehicle(STORY_VEHICLE);
for (const file of ['driving', 'sounds', 'vehicles']) onDataChange(file, () => setVehicle(vehicle.name));
