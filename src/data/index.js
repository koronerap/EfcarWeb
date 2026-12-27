// All tunable values. The developer panel edits these objects in place, so read
// them when needed instead of copying them.
import atmosphere from './atmosphere.json';
import audio from './audio.json';
import autoQuality from './autoQuality.json';
import callers from './callers.json';
import camera from './camera.json';
import car from './car.json';
import characters from './characters.json';
import cockpit from './cockpit.json';
import controls from './controls.json';
import driving from './driving.json';
import effects from './effects.json';
import events from './events.json';
import finish from './finish.json';
import garage from './garage.json';
import graphics from './graphics.json';
import hud from './hud.json';
import interiors from './interiors.json';
import load from './load.json';
import map from './map.json';
import minimap from './minimap.json';
import missions from './missions.json';
import particles from './particles.json';
import passengers from './passengers.json';
import regions from './regions.json';
import roadside from './roadside.json';
import scoring from './scoring.json';
import shops from './shops.json';
import showcase from './showcase.json';
import signals from './signals.json';
import sky from './sky.json';
import sounds from './sounds.json';
import story from './story.json';
import street from './street.json';
import surfaces from './surfaces.json';
import traffic from './traffic.json';
import tutorial from './tutorial.json';
import vehicles from './vehicles.json';
import world from './world.json';

export const data = { driving, vehicles, audio, camera, cockpit, interiors, car, world, sky, surfaces, atmosphere, particles, effects, map, street, traffic, regions, signals, events, finish, shops, roadside, scoring, sounds, hud, minimap, controls, characters, callers, passengers, story, missions, load, showcase, garage, tutorial, graphics, autoQuality };

const listeners = [];

// For values that are baked into textures, materials or buffers.
export function onDataChange(file, listener) {
  listeners.push({ file, listener });
}

export function notifyDataChange(file) {
  for (const entry of listeners) if (entry.file === file) entry.listener();
}
